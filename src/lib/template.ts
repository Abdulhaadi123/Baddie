import { formatPKR } from "./format";
import type { PublicSettings } from "./store-settings";

/**
 * Editable copy (FAQ answers, policy pages, announcement) can mention store facts as `{{placeholders}}`. They are filled
 * from the live settings when the page is shown, so changing the delivery fee or the return window in Settings updates
 * every sentence that mentions it. An unknown placeholder is left visible so a typo is easy to spot.
 */
export type TemplateVars = Record<string, string>;

export function settingsVars(s: PublicSettings): TemplateVars {
  const std = s.delivery.find((d) => d.id === "standard");
  const exp = s.delivery.find((d) => d.id === "express");
  return {
    storeName: s.name,
    email: s.email,
    phone: s.phone,
    hours: s.hours,
    address: s.address,
    freeShippingThreshold: s.freeShippingThreshold > 0 ? formatPKR(s.freeShippingThreshold) : "",
    returnWindowDays: String(s.returnWindowDays),
    standardLabel: std?.label ?? "Standard delivery",
    standardEta: std?.eta ?? "",
    standardFee: formatPKR(std?.fee ?? 0),
    expressLabel: exp?.label ?? "Express delivery",
    expressEta: exp?.eta ?? "",
    expressFee: formatPKR(exp?.fee ?? 0),
    expressCities: s.expressCities.join(", "),
  };
}

export const TEMPLATE_PLACEHOLDERS = [
  "storeName", "email", "phone", "hours", "address", "freeShippingThreshold", "returnWindowDays",
  "standardLabel", "standardEta", "standardFee", "expressLabel", "expressEta", "expressFee", "expressCities",
] as const;

/** Only names that were really given are filled: `{{constructor}}` or `{{toString}}` must not pick up what every object inherits. */
export const fillTemplate = (text: string, vars: TemplateVars): string =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => (Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : undefined) ?? match);
