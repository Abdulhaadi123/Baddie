/**
 * Store settings: everything a shop owner changes without touching code (contact details, delivery fees, payment
 * methods, the announcement bar, the hero product). The live values are stored in the database and edited in the admin
 * panel under Settings; this file holds the types, the defaults used to seed a new database, and a few pure helpers
 * that both the server and the browser use.
 *
 * The defaults are PLACEHOLDERS. The contact email, bank details and delivery fees must be replaced from the admin panel
 * before launch. Nothing here talks to a real bank, courier or payment gateway.
 */

export type DeliveryId = "standard" | "express";
export type PaymentMethodId = "cod" | "bank-transfer";

export interface DeliveryOption {
  id: DeliveryId;
  label: string;
  eta: string;
  fee: number;
  note?: string;
  enabled: boolean;
  /** free when the order total is at least this (standard only). Filled in from the free-shipping threshold. */
  freeOver?: number;
}

export interface PaymentOption {
  id: PaymentMethodId;
  label: string;
  blurb: string;
  detail: string;
  enabled: boolean;
}

export interface BankDetails {
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  iban: string;
}

export interface Principle {
  title: string;
  text: string;
}

export interface StoreSettings {
  name: string;
  /** the short line under the name: footer, loader, page titles */
  tagline: string;
  /** what the product is, in two or three words (shown in the intro loader) */
  descriptor: string;
  /** one or two sentences about the brand: search results, link previews and the top of the story page */
  description: string;
  /** the "rules" shown on the home page and the story page, in order */
  principles: Principle[];
  currency: "PKR";
  email: string;
  phone: string;
  /** digits only with country code, e.g. 923001234567. Empty hides the WhatsApp buttons. */
  whatsappNumber: string;
  address: string;
  hours: string;
  /** orders at or above this get free standard delivery. 0 turns free delivery off. */
  freeShippingThreshold: number;
  returnWindowDays: number;
  /** a size with this many units or fewer is flagged "low stock" in the admin panel */
  lowStockThreshold: number;
  delivery: DeliveryOption[];
  expressCities: string[];
  payment: PaymentOption[];
  bank: BankDetails;
  announcement: { enabled: boolean; text: string; href: string };
  /** the product shown in the hero and the default for the 3D unboxing */
  heroProductId: string;
  /** the "house favourites" row on the home page, in order. Anything off sale is skipped; the row is topped up with popular fragrances. */
  homeFeaturedIds: string[];
  /** when false, checkout shows `ordersClosedMessage` and no order can be placed */
  ordersOpen: boolean;
  ordersClosedMessage: string;
  socials: { instagram: string; tiktok: string; youtube: string };
  updatedAt: string;
}

/** Settings every visitor may see. The bank account is deliberately left out: it is shown only to someone who has just ordered by bank transfer. */
export type PublicSettings = Omit<StoreSettings, "bank" | "updatedAt">;

export const DEFAULT_SETTINGS: StoreSettings = {
  name: "BADDIE",
  tagline: "Wear the warning.",
  descriptor: "Extrait de Parfum",
  description:
    "BADDIE is a bold extrait de parfum house. Roll-on fragrances in black matte packaging, built to be noticed: confident, a little dangerous, never apologetic. Cash on delivery across Pakistan.",
  principles: [
    { title: "Be the first thing they notice.", text: "Our extraits are concentrated on purpose. A single roll on the wrist writes the first line of every entrance." },
    { title: "Black, cream, one warning in red.", text: "The packaging stays quiet so the scent can be loud. Matte black, a stencilled wordmark, a flash of red where it matters." },
    { title: "Small enough to carry everywhere.", text: "A roll-on lives in a pocket, a clutch, a gym bag. Reapply on the way into the room that matters." },
    { title: "No apologies in the base notes.", text: "Amber, vanilla, smoke and spice anchor everything we make, so what you wear at seven is still there at midnight." },
  ],
  currency: "PKR",
  email: "hello@baddie.example",
  phone: "",
  whatsappNumber: "",
  address: "",
  hours: "Mon – Sat, 11am – 7pm PKT",
  freeShippingThreshold: 6000,
  returnWindowDays: 7,
  lowStockThreshold: 5,
  delivery: [
    { id: "standard", label: "Standard delivery", eta: "3–5 working days", fee: 300, note: "Across Pakistan", enabled: true },
    { id: "express", label: "Express delivery", eta: "1–2 working days", fee: 500, note: "Major cities only", enabled: true },
  ],
  expressCities: ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan"],
  payment: [
    {
      id: "cod",
      label: "Cash on delivery",
      blurb: "Pay in cash when your order arrives.",
      detail: "Please keep the exact amount ready. You can check the parcel before paying.",
      enabled: true,
    },
    {
      id: "bank-transfer",
      label: "Bank transfer",
      blurb: "Pay by bank transfer, then share the receipt.",
      detail: "We show the account details on the next page. Your order is confirmed once the transfer is received.",
      enabled: true,
    },
  ],
  bank: {
    bankName: "Your bank name",
    accountTitle: "BADDIE (sample)",
    accountNumber: "0000-0000000-00",
    iban: "PK00 XXXX 0000 0000 0000 0000",
  },
  announcement: { enabled: false, text: "", href: "" },
  heroProductId: "red-flag",
  homeFeaturedIds: ["red-flag", "velvet-crown", "noir-intent", "sweet-trouble", "cold-shoulder", "gilded-rebel", "citrus-riot", "pearl-menace"],
  ordersOpen: true,
  ordersClosedMessage: "We are not taking new orders right now. Please check back soon.",
  socials: { instagram: "", tiktok: "", youtube: "" },
  updatedAt: "2026-12-01T00:00:00.000Z",
};

/** Delivery options as customers see them: only the enabled ones, with the free-shipping rule filled in. */
export function deliveryOptions(s: Pick<StoreSettings, "delivery" | "freeShippingThreshold">): DeliveryOption[] {
  return s.delivery
    .filter((d) => d.enabled)
    .map((d) => (d.id === "standard" && s.freeShippingThreshold > 0 ? { ...d, freeOver: s.freeShippingThreshold } : { ...d, freeOver: undefined }));
}

export const paymentOptions = (s: Pick<StoreSettings, "payment">): PaymentOption[] => s.payment.filter((p) => p.enabled);

export const paymentMethodLabel = (s: Pick<StoreSettings, "payment">, id: PaymentMethodId): string =>
  s.payment.find((p) => p.id === id)?.label ?? (id === "cod" ? "Cash on delivery" : "Bank transfer");

export const whatsappLink = (s: Pick<StoreSettings, "whatsappNumber">, text = "Hello BADDIE, I have a question about an order."): string | null =>
  s.whatsappNumber ? `https://wa.me/${s.whatsappNumber}?text=${encodeURIComponent(text)}` : null;

/** Express delivery is offered only in the listed cities. An empty list means everywhere. */
export const expressAvailableIn = (s: Pick<StoreSettings, "expressCities">, city?: string): boolean =>
  !city || !s.expressCities.length || s.expressCities.some((c) => c.trim().toLowerCase() === city.trim().toLowerCase());

/** The social profiles that have an address filled in (Settings → Social). Empty ones are not shown anywhere. */
export const socialLinks = (s: Pick<StoreSettings, "socials">): { id: "instagram" | "tiktok" | "youtube"; label: string; url: string }[] =>
  (
    [
      { id: "instagram", label: "Instagram", url: s.socials.instagram },
      { id: "tiktok", label: "TikTok", url: s.socials.tiktok },
      { id: "youtube", label: "YouTube", url: s.socials.youtube },
    ] as const
  ).filter((x) => /^https:\/\//i.test(x.url.trim())).map((x) => ({ ...x, url: x.url.trim() }));
