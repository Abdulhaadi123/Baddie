"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { normalizeWhatsapp } from "@/lib/phone";
import { PHOTO_SLOTS, type PhotoSlot, type StoreSettings } from "@/lib/store-settings";
import { updateSettings } from "@/server/services/admin/settings";
import { adminAction } from "@/server/web/action";
import { flag, jsonField, listField, many, outcome, parse, readForm, text, whole } from "@/server/web/form";
import type { FormObject } from "@/server/web/form";
import type { StaffCall } from "@/server/auth/dal";

/**
 * One Server Action per card of the Settings screen. Each sends only its own settings to `updateSettings`, which checks
 * the finished settings as a whole (the shop must still be able to take an order) and writes them in one step.
 */

type Patch = Partial<Omit<StoreSettings, "currency" | "updatedAt">>;

async function save(call: StaffCall, form: FormObject, patch: Patch, message = "Saved. The shop uses it straight away.") {
  const result = await updateSettings(call.ctx, call.actor, patch);
  if (result.ok) refresh();
  return outcome(result, form, message);
}

/* ------------------------------------------------------------------------------------------------ contact */

const contact = z.object({
  name: text("the shop name", { min: 1, max: 40 }),
  tagline: text("the tagline", { max: 60 }),
  descriptor: text("the product descriptor", { max: 40 }),
  description: text("the description", { max: 400 }),
  email: text("the shop email", { min: 3, max: 120 }),
  phone: text("the phone number", { max: 30 }),
  whatsappNumber: text("the WhatsApp number", { max: 30 }),
  address: text("the address", { max: 200 }),
  hours: text("the opening hours", { max: 80 }),
});

export const saveContactAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(contact, form);
  if (!p.ok) return p.state;
  return save(call, form, { ...p.data, email: p.data.email.toLowerCase(), whatsappNumber: normalizeWhatsapp(p.data.whatsappNumber) });
});

/* ------------------------------------------------------------------------------------------------ brand */

const principle = z.object({
  title: z.string().trim().max(80, "A principle heading must be at most 80 characters."),
  text: z.string().trim().max(300, "A principle can be at most 300 characters."),
});

export const savePrinciplesAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ principles: jsonField("principles", z.array(principle).max(6, "Six principles at most."), []) }), form);
  if (!p.ok) return p.state;
  // a row left completely empty is dropped; a half-filled one is left for the check to refuse
  const principles = p.data.principles.filter((r) => r.title || r.text);
  return save(call, form, { principles });
});

/* ------------------------------------------------------------------------------------------------ announcement */

export const saveAnnouncementAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ enabled: flag, text: text("the announcement", { max: 140 }), href: text("the link", { max: 200 }) }), form);
  if (!p.ok) return p.state;
  return save(call, form, { announcement: p.data });
});

/* ------------------------------------------------------------------------------------------------ delivery */

const delivery = z.object({
  standardEnabled: flag,
  standardLabel: text("the standard delivery name", { min: 1, max: 40 }),
  standardEta: text("the standard delivery time", { max: 40 }),
  standardFee: whole("the standard delivery fee", { max: 100_000 }),
  standardNote: text("the standard delivery note", { max: 80 }),
  expressEnabled: flag,
  expressLabel: text("the express delivery name", { min: 1, max: 40 }),
  expressEta: text("the express delivery time", { max: 40 }),
  expressFee: whole("the express delivery fee", { max: 100_000 }),
  expressNote: text("the express delivery note", { max: 80 }),
  freeShippingThreshold: whole("the free-delivery limit"),
  expressCities: listField("the express cities", { max: 60, each: 40, split: /[\n,]+/ }),
});

export const saveDeliveryAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(delivery, form);
  if (!p.ok) return p.state;
  const d = p.data;
  return save(call, form, {
    delivery: [
      { id: "standard", label: d.standardLabel, eta: d.standardEta, fee: d.standardFee, note: d.standardNote, enabled: d.standardEnabled },
      { id: "express", label: d.expressLabel, eta: d.expressEta, fee: d.expressFee, note: d.expressNote, enabled: d.expressEnabled },
    ],
    freeShippingThreshold: d.freeShippingThreshold,
    expressCities: d.expressCities,
  });
});

/* ------------------------------------------------------------------------------------------------ payment */

// cash on delivery is the only way to pay, so there is nothing to switch on or off: only its wording is edited
const payment = z.object({
  codLabel: text("the cash on delivery name", { min: 1, max: 40 }),
  codBlurb: text("the cash on delivery summary", { max: 140 }),
  codDetail: text("the cash on delivery details", { max: 300 }),
});

export const savePaymentAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(payment, form);
  if (!p.ok) return p.state;
  const d = p.data;
  return save(call, form, { payment: [{ id: "cod", label: d.codLabel, blurb: d.codBlurb, detail: d.codDetail, enabled: true }] });
});

/* ------------------------------------------------------------------------------------------------ taking orders, returns, stock */

export const saveOrderingAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ ordersOpen: flag, ordersClosedMessage: text("the message", { max: 200 }) }), form);
  if (!p.ok) return p.state;
  return save(call, form, p.data, p.data.ordersOpen ? "Saved. The shop is taking orders." : "Saved. New orders are paused.");
});

export const saveOperationsAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ returnWindowDays: whole("the return window", { max: 90 }), lowStockThreshold: whole("the low-stock warning", { max: 1000 }) }), form);
  if (!p.ok) return p.state;
  return save(call, form, p.data);
});

/* ------------------------------------------------------------------------------------------------ home page, social */

export const saveHomeAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ heroProductId: text("the hero fragrance", { min: 1, max: 60 }), homeFeaturedIds: many(z.string().trim().min(1).max(60)) }), form);
  if (!p.ok) return p.state;
  return save(call, form, { heroProductId: p.data.heroProductId, homeFeaturedIds: [...new Set(p.data.homeFeaturedIds)] });
});

/* ------------------------------------------------------------------------------------------------ site photos */

const sitePhoto = z.object({
  src: z.string().trim().min(1).max(400),
  alt: z.string().trim().max(200, "A photo description can be up to 200 characters."),
  w: z.number().int().min(1).max(20_000),
  h: z.number().int().min(1).max(20_000),
});

/** One picture picker per place (see PHOTO_SLOTS). A picker left empty means "no photo there": that place is left out of the page. */
export const savePhotosAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const shape = Object.fromEntries(PHOTO_SLOTS.map((slot) => [slot, jsonField("photo", sitePhoto.nullable(), null)]));
  const p = parse(z.object(shape), form);
  if (!p.ok) return p.state;
  const picked = p.data as Record<PhotoSlot, z.infer<typeof sitePhoto> | null>;
  const photos = Object.fromEntries(PHOTO_SLOTS.flatMap((slot) => (picked[slot] ? [[slot, picked[slot]]] : [])));
  return save(call, form, { photos });
});

export const saveSocialsAction = adminAction("settings:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ instagram: text("the Instagram link", { max: 200 }), tiktok: text("the TikTok link", { max: 200 }), youtube: text("the YouTube link", { max: 200 }) }), form);
  if (!p.ok) return p.state;
  return save(call, form, { socials: p.data });
});
