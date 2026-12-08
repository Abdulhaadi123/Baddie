import "server-only";
import { sameValue } from "@/lib/same-value";
import { DEFAULT_SETTINGS, PHOTO_SLOTS, type StoreSettings } from "@/lib/store-settings";
import { isEmail } from "@/lib/validation";
import { isInternalHref } from "@/lib/markdown";
import type { Ctx } from "../../context";
import type { SettingsRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { writeAudit, type Actor } from "../audit";
import { loadSettings } from "../catalog";
import { isShopPicture } from "./catalog";
import { unknownPlaceholders } from "./content";
import type { Result } from "../staff";

/**
 * The store settings, from the shop's side. A change is checked as a whole (the finished settings must still let a
 * customer check out: one delivery option and one way to pay must stay switched on) and written in one step, whichever
 * card of the Settings screen it came from.
 */

const fail = (error: string, field?: string): { ok: false; error: string; field?: string } => ({ ok: false, error, field });
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const httpsOrEmpty = (v: string) => v === "" || /^https:\/\/[^\s]{3,}$/i.test(v);

/** What is wrong with these finished settings, or null. The product ids are checked against the shop's products. */
export function problemWithSettings(s: StoreSettings, products: { id: string; status: string }[]): { error: string; field?: string } | null {
  const bad = (error: string, field?: string) => ({ error, field });
  if (!s.name.trim() || s.name.length > 40) return bad("The shop name is required and can be up to 40 characters.", "name");
  if (s.tagline.length > 60) return bad("Keep the tagline under 60 characters.", "tagline");
  if (s.descriptor.length > 40) return bad("Keep the product descriptor under 40 characters.", "descriptor");
  if (s.description.length > 400) return bad("Keep the description under 400 characters.", "description");
  if (s.principles.length > 6) return bad("Six principles at most.", "principles");
  if (s.principles.some((p) => !p.title.trim() || !p.text.trim() || p.title.length > 80 || p.text.length > 300)) return bad("Each principle needs a heading (up to 80 characters) and a sentence (up to 300).", "principles");
  if (!isEmail(s.email)) return bad("Enter the email customers and order alerts go to.", "email");
  if (s.phone.length > 30) return bad("That phone number is too long.", "phone");
  if (s.whatsappNumber !== "" && !/^\d{8,15}$/.test(s.whatsappNumber)) return bad("WhatsApp: digits only, with the country code and no plus sign, like 923001234567.", "whatsappNumber");
  if (s.address.length > 200 || s.hours.length > 80) return bad("The address or the opening hours are too long.", "address");
  if (!isInt(s.freeShippingThreshold) || s.freeShippingThreshold < 0 || s.freeShippingThreshold > 10_000_000) return bad("Free delivery starts at a whole number of rupees (0 turns it off).", "freeShippingThreshold");
  if (!isInt(s.returnWindowDays) || s.returnWindowDays < 0 || s.returnWindowDays > 90) return bad("The return window is 0 to 90 days.", "returnWindowDays");
  if (!isInt(s.lowStockThreshold) || s.lowStockThreshold < 0 || s.lowStockThreshold > 1000) return bad("The low-stock warning is a whole number from 0 to 1000.", "lowStockThreshold");

  if (s.delivery.map((d) => d.id).sort().join() !== "express,standard") return bad("Both delivery options must stay in the list.", "delivery");
  for (const d of s.delivery) {
    if (!d.label.trim() || d.label.length > 40 || d.eta.length > 40 || (d.note ?? "").length > 80) return bad(`Check the ${d.id} delivery name, timing and note.`, "delivery");
    if (!isInt(d.fee) || d.fee < 0 || d.fee > 100_000) return bad(`The ${d.id} delivery fee is a whole number of rupees.`, "delivery");
  }
  if (!s.delivery.some((d) => d.enabled)) return bad("Keep at least one delivery option on, or customers cannot check out.", "delivery");
  if (s.expressCities.length > 60 || s.expressCities.some((c) => !c.trim() || c.length > 40)) return bad("The express city list is too long or has an empty entry.", "expressCities");

  // cash on delivery is the only way to pay for now, so it has to stay listed and switched on or nobody can check out
  if (s.payment.map((p) => p.id).sort().join() !== "cod") return bad("Cash on delivery must stay in the list of ways to pay.", "payment");
  for (const p of s.payment) if (!p.label.trim() || p.label.length > 40 || p.blurb.length > 140 || p.detail.length > 300) return bad(`Check the ${p.id} payment name and text.`, "payment");
  if (!s.payment.some((p) => p.enabled)) return bad("Cash on delivery is the only way to pay, so it has to stay switched on.", "payment");

  if (s.announcement.enabled && (!s.announcement.text.trim() || s.announcement.text.length > 140)) return bad("The announcement needs text of up to 140 characters.", "announcement");
  if (s.announcement.href && !isInternalHref(s.announcement.href) && !/^https:\/\/\S+$/i.test(s.announcement.href)) return bad("The announcement link must start with / or https://", "announcement");
  if (s.ordersClosedMessage.length > 200) return bad("Keep the closed-shop message under 200 characters.", "ordersClosedMessage");
  if (Object.values(s.socials).some((v) => !httpsOrEmpty(v) || v.length > 200)) return bad("Social links must start with https://", "socials");
  for (const [slot, p] of Object.entries(s.photos ?? {})) {
    if (!(PHOTO_SLOTS as readonly string[]).includes(slot)) return bad(`“${slot}” is not a place a photo can go.`, "photos");
    if (!p || typeof p.src !== "string" || p.src.length === 0 || p.src.length > 400) return bad("A site photo has no picture address.", "photos");
    if (typeof p.alt !== "string" || p.alt.length > 200) return bad("A photo description can be up to 200 characters.", "photos");
    if (!isInt(p.w) || !isInt(p.h) || p.w < 1 || p.h < 1 || p.w > 20_000 || p.h > 20_000) return bad("A site photo needs its width and height.", "photos");
  }

  const live = new Set(products.filter((p) => p.status === "active").map((p) => p.id));
  if (!live.has(s.heroProductId)) return bad("The hero fragrance must be a product that is on sale.", "heroProductId");
  if (s.homeFeaturedIds.length > 12) return bad("Pick up to 12 favourites for the home page.", "homeFeaturedIds");
  if (s.homeFeaturedIds.some((id) => !products.some((p) => p.id === id))) return bad("One of the chosen favourites no longer exists.", "homeFeaturedIds");

  const unknown = unknownPlaceholders(s.announcement.text, s.ordersClosedMessage, ...s.payment.flatMap((p) => [p.blurb, p.detail]), ...s.delivery.map((d) => d.note ?? ""));
  if (unknown.length) return bad(`The text uses {{${unknown[0]}}}, which the site does not know.`);
  return null;
}

/** Changes the given settings and keeps the rest. Returns the finished settings. */
export async function updateSettings(ctx: Ctx, actor: Actor, patch: Partial<Omit<StoreSettings, "currency" | "updatedAt">>): Promise<Result<{ settings: SettingsRecord }>> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ settings: SettingsRecord }>> => {
    const current = await loadSettings(tx);
    const next: SettingsRecord = { ...current, ...patch, currency: "PKR", updatedAt: now.toISOString(), id: "store" };
    const problem = problemWithSettings(next, await tx.find("products"));
    if (problem) return fail(problem.error, problem.field);
    // a photo has to be a picture the shop stores itself (an upload), never an address typed in from elsewhere
    if (patch.photos && Object.values(patch.photos).some((p) => !isShopPicture(p.src, ctx.storage))) return fail("Site photos have to be pictures uploaded here.", "photos");
    const changed = (Object.keys(patch) as (keyof StoreSettings)[]).filter((k) => !sameValue(current[k], next[k]));
    if (!changed.length) return { ok: true, settings: current };
    const settings = await tx.upsert("settings", next);
    // the audit lists WHICH settings changed, never their values
    await writeAudit(tx, actor, { action: "settings.update", entity: "settings", entityId: "store", summary: `Changed ${changed.join(", ")}`, meta: { changed } }, now);
    return { ok: true, settings };
  });
}

/** The things an owner should fix before opening the shop, found by comparing the settings with the factory defaults. */
export interface SetupItem {
  id: string;
  label: string;
  done: boolean;
  href: string;
}

export async function setupChecklist(db: Reader): Promise<SetupItem[]> {
  const [s, products, staff] = await Promise.all([loadSettings(db), db.find("products", { where: { status: "active" } }), db.find("staff")]);
  return [
    { id: "email", label: "Set the email that order alerts and customer replies use", done: s.email !== DEFAULT_SETTINGS.email, href: "/admin/settings#contact" },
    { id: "whatsapp", label: "Add your WhatsApp number (or leave it off on purpose)", done: s.whatsappNumber !== "", href: "/admin/settings#contact" },
    { id: "delivery", label: "Check the delivery fees and free-delivery limit", done: !sameValue(s.delivery, DEFAULT_SETTINGS.delivery) || s.freeShippingThreshold !== DEFAULT_SETTINGS.freeShippingThreshold, href: "/admin/settings#delivery" },
    { id: "products", label: "Put at least one fragrance on sale", done: products.length > 0, href: "/admin/products" },
    { id: "team", label: "Invite a second person so the shop is not tied to one login", done: staff.filter((m) => !m.disabled).length > 1, href: "/admin/staff" },
  ];
}
