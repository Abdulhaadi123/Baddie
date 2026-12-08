/**
 * Store settings: everything a shop owner changes without touching code (contact details, delivery fees, payment
 * methods, the announcement bar, the hero product). The live values are stored in the database and edited in the admin
 * panel under Settings; this file holds the types, the defaults used to seed a new database, and a few pure helpers
 * that both the server and the browser use.
 *
 * The defaults are PLACEHOLDERS. The contact email and delivery fees must be replaced from the admin panel before launch.
 * Nothing here talks to a real courier or payment gateway: for now the only way to pay is cash on delivery.
 */

export type DeliveryId = "standard" | "express";
/**
 * The ways to pay. Cash on delivery is the only one for now; a card or wallet method added later becomes a second member
 * here and a second entry in `StoreSettings.payment`.
 */
export type PaymentMethodId = "cod";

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

export interface Principle {
  title: string;
  text: string;
}

/**
 * The photographs shown around the site, by place: the home page collage, the manifesto, the story page and the
 * unboxing. They live in the settings (so the owner can replace them in Settings → Site photos) and the pictures
 * themselves in the picture storage (Cloudinary on the live shop). A place without a photo is simply left out.
 */
export const PHOTO_SLOTS = ["boxesWide", "boxInHands", "vialInHands", "vialAtTable", "boxesTall"] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];

export interface SitePhoto {
  src: string;
  alt: string;
  w: number;
  h: number;
}

/** What each place is, for the admin screen. */
export const PHOTO_LABELS: Record<PhotoSlot, string> = {
  boxesWide: "Wide shot of the boxes (home collage, story page, unboxing)",
  boxInHands: "The box in hands (home collage, unboxing)",
  vialInHands: "The roll-on in hands (home collage, story page, unboxing)",
  vialAtTable: "The roll-on at a café table (home collage)",
  boxesTall: "Tall shot of the boxes (home manifesto, home collage, story page)",
};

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
  announcement: { enabled: boolean; text: string; href: string };
  /** the product shown in the hero and the default for the 3D unboxing */
  heroProductId: string;
  /** the "house favourites" row on the home page, in order. Anything off sale is skipped; the row is topped up with popular fragrances. */
  homeFeaturedIds: string[];
  /** when false, checkout shows `ordersClosedMessage` and no order can be placed */
  ordersOpen: boolean;
  ordersClosedMessage: string;
  socials: { instagram: string; tiktok: string; youtube: string };
  /** the site photographs (see PHOTO_SLOTS) */
  photos: Partial<Record<PhotoSlot, SitePhoto>>;
  updatedAt: string;
}

/** Settings every visitor may see: all of them, except when they were last changed. */
export type PublicSettings = Omit<StoreSettings, "updatedAt">;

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
  ],
  announcement: { enabled: false, text: "", href: "" },
  heroProductId: "red-flag",
  homeFeaturedIds: ["red-flag", "velvet-crown", "noir-intent", "sweet-trouble", "cold-shoulder", "gilded-rebel", "citrus-riot", "pearl-menace"],
  ordersOpen: true,
  ordersClosedMessage: "We are not taking new orders right now. Please check back soon.",
  socials: { instagram: "", tiktok: "", youtube: "" },
  photos: {},
  updatedAt: "2026-12-01T00:00:00.000Z",
};

/** Delivery options as customers see them: only the enabled ones, with the free-shipping rule filled in. */
export function deliveryOptions(s: Pick<StoreSettings, "delivery" | "freeShippingThreshold">): DeliveryOption[] {
  return s.delivery
    .filter((d) => d.enabled)
    .map((d) => (d.id === "standard" && s.freeShippingThreshold > 0 ? { ...d, freeOver: s.freeShippingThreshold } : { ...d, freeOver: undefined }));
}

export const paymentOptions = (s: Pick<StoreSettings, "payment">): PaymentOption[] => s.payment.filter((p) => p.enabled);

/** The name of a way to pay. An order placed under an older set of methods may name one that no longer exists, so any id is accepted. */
export const paymentMethodLabel = (s: Pick<StoreSettings, "payment">, id: string): string => {
  const known = s.payment.find((p) => p.id === id)?.label;
  if (known) return known;
  return id === "cod" ? "Cash on delivery" : id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, " ");
};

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
