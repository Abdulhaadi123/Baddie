/**
 * THE DATA MODEL.
 *
 * Every table the shop uses, as plain TypeScript records. The storage adapters (file, memory, and later your database)
 * only know "collections of records with a string id"; the shape of each record is defined here and checked by the
 * services that write them. When you connect Supabase or MongoDB, each interface below becomes one table or collection.
 *
 * Conventions: ids are strings, money is whole PKR, dates are ISO-8601 strings, optional values are `null` (never
 * `undefined`) so they survive JSON and SQL equally well.
 */
import type { Concentration, FamilyId, Gender, LineId, MoodId, ProductKind } from "@/data/catalog/taxonomy";
import type { NotePyramid, ProductImage, SetItem, VariantOption } from "@/data/catalog/types";
import type { CouponType } from "@/lib/commerce/coupons";
import type { Address, Order, SavedAddress } from "@/lib/commerce/orders";
import type { PaymentMethodId, StoreSettings } from "@/lib/store-settings";

/* ------------------------------------------------------------------------------------------------ people */

export type StaffRole = "owner" | "manager" | "support";

/** An admin-panel user. Staff are kept apart from shoppers on purpose: a stolen shopper login can never reach the admin. */
export interface StaffRecord {
  id: string;
  /** lower-case */
  email: string;
  name: string;
  role: StaffRole;
  /** `scrypt$N$r$p$salt$hash` (see server/auth/password.ts) */
  passwordHash: string;
  passwordChangedAt: string;
  /** set when an owner creates or resets the account: the person must choose their own password before anything else */
  mustChangePassword: boolean;
  disabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
}

export interface CustomerRecord {
  id: string;
  /** lower-case */
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
  passwordChangedAt: string;
  emailVerifiedAt: string | null;
  newsletter: boolean;
  addresses: SavedAddress[];
  /** product ids */
  wishlist: string[];
  disabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SessionKind = "staff" | "customer";

export interface SessionRecord {
  id: string;
  kind: SessionKind;
  subjectId: string;
  /** SHA-256 of the cookie value. The cookie itself is never stored, so a database leak cannot be replayed. */
  tokenHash: string;
  createdAt: string;
  lastSeenAt: string;
  /** the session ends when it has been idle this long ... */
  idleExpiresAt: string;
  /** ... or this long after it began, whichever comes first */
  expiresAt: string;
  ip: string | null;
  userAgent: string | null;
}

export type TokenPurpose = "password-reset" | "email-verify";

/** One-time links sent by email (password reset, email verification). Stored hashed, single use, short lived. */
export interface TokenRecord {
  id: string;
  purpose: TokenPurpose;
  subjectKind: SessionKind;
  subjectId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
}

/** A counter for rate limiting, keyed like `login:staff:email:ana@x.com`. */
export interface RateLimitRecord {
  /** the key */
  id: string;
  count: number;
  windowStart: string;
  lockedUntil: string | null;
}

export type AuditActorKind = "staff" | "customer" | "system";

export interface AuditRecord {
  id: string;
  at: string;
  actorKind: AuditActorKind;
  actorId: string | null;
  /** name and email at the time, so the trail stays readable after an account is renamed or removed */
  actorLabel: string;
  /** dotted verb, e.g. `product.update`, `auth.login.failed` */
  action: string;
  entity: string | null;
  entityId: string | null;
  summary: string;
  meta: Record<string, unknown> | null;
  ip: string | null;
}

/* ------------------------------------------------------------------------------------------------ catalogue */

export type ProductStatus = "active" | "draft" | "archived";

export interface ProductRecord {
  id: string;
  /** the URL: /product/<slug>. Unique. */
  slug: string;
  /** only `active` products are visible and can be bought */
  status: ProductStatus;
  kind: ProductKind;
  line: LineId;
  gender: Gender;
  name: string;
  tagline: string;
  concentration: Concentration;
  families: FamilyId[];
  moods: MoodId[];
  intensity: 1 | 2 | 3 | 4 | 5;
  longevity: string;
  sillage: string;
  notes: NotePyramid;
  /** starting price in PKR (the smallest size, or the whole price of a set) */
  price: number;
  salePrice: number | null;
  /** units on the shelf when the product has no size options (sets). With sizes, each size carries its own stock. */
  stock: number;
  /** sizes, each with its own price step and stock. Empty for sets. */
  variants: VariantOption[];
  /** sets only: the fragrances inside */
  contains: SetItem[];
  popularity: number;
  isNew: boolean;
  isBestseller: boolean;
  isTrending: boolean;
  isLimited: boolean;
  /** colour of the liquid */
  tint: string;
  /** colour of the small print on the bottle */
  accent: string;
  nameColor: string | null;
  trim: "chrome" | "gold" | "black" | "rose" | null;
  /** the card image. Null draws the bottle from its specification instead. */
  image: ProductImage | null;
  gallery: ProductImage[];
  sku: string;
  description: string;
  story: string;
  howToWear: string[];
  care: string;
  /** highlight bullets on the product page. Empty uses the defaults for the line. */
  highlights: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionRecord {
  id: string;
  name: string;
  tagline: string;
  blurb: string;
  productIds: string[];
  /** product id whose picture sits on the tile */
  cover: string;
  tint: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  blurb: string;
  /** where the tile goes: /shop?gender=women, /collections/limited, ... */
  href: string;
  cover: string;
  tint: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  at: string;
  productId: string;
  /** null for products without sizes */
  variantId: string | null;
  /** negative when units leave the shelf */
  delta: number;
  before: number;
  after: number;
  reason: "sale" | "cancellation" | "restock" | "correction" | "damaged" | "return" | "initial";
  note: string | null;
  orderId: string | null;
  actorLabel: string;
}

/* ------------------------------------------------------------------------------------------------ selling */

export interface InternalNote {
  id: string;
  at: string;
  by: string;
  text: string;
}

/** An order as stored: the public order plus what only the shop should see. */
export interface OrderRecord extends Order {
  customerId: string | null;
  couponId: string | null;
  internalNotes: InternalNote[];
  /** true once cancelling the order has put its units back on the shelf */
  stockRestored: boolean;
  ip: string | null;
}

export type { CouponType };

export interface CouponRecord {
  id: string;
  /** upper-case, unique */
  code: string;
  label: string;
  type: CouponType;
  /** percent (0-100) or PKR amount */
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  /** total redemptions allowed, null for unlimited */
  usageLimit: number | null;
  usedCount: number;
  /** promote it on the home page (the offers block shows the featured codes that are live) */
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------------------------------------ customers talking to us */

export type MessageStatus = "new" | "read" | "replied" | "archived";

export interface MessageRecord {
  id: string;
  at: string;
  name: string;
  email: string;
  phone: string;
  topic: string;
  orderRef: string;
  message: string;
  status: MessageStatus;
  note: string;
  ip: string | null;
}

export interface SubscriberRecord {
  id: string;
  /** lower-case, unique */
  email: string;
  subscribedAt: string;
  source: string;
  unsubscribedAt: string | null;
}

/* ------------------------------------------------------------------------------------------------ content */

export interface TestimonialRecord {
  id: string;
  quote: string;
  name: string;
  city: string;
  /** the fragrance they are talking about */
  scent: string;
  /** true until a real, permissioned customer line replaces it; sample lines are labelled on the page */
  isSample: boolean;
  published: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FaqRecord {
  id: string;
  /** the group heading it sits under */
  group: string;
  q: string;
  /** plain text */
  a: string;
  linkLabel: string;
  linkHref: string;
  published: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface PageSection {
  id: string;
  title: string;
  /** a small markdown subset: paragraphs, **bold**, *italic*, [links](/path), and "- " bullet lists */
  body: string;
}

/** An editable text page (shipping, returns, privacy, terms). */
export interface PageRecord {
  /** the slug */
  id: string;
  title: string;
  /** shown under the page heading */
  intro: string;
  sections: PageSection[];
  /** the date printed as "Last updated" */
  updatedLabel: string;
  /** true until the owner has had the text reviewed; the page shows a "template text" notice while it is set */
  sample: boolean;
  updatedAt: string;
}

/** The singleton settings document lives under this id in the `settings` collection. */
export interface SettingsRecord extends StoreSettings {
  id: "store";
}

/* ------------------------------------------------------------------------------------------------ plumbing */

/** An email the shop "sent" while no real mail provider is connected. Shown in the admin panel under Outbox. */
export interface OutboxRecord {
  id: string;
  at: string;
  to: string;
  subject: string;
  text: string;
  kind: string;
}

export interface MediaRecord {
  id: string;
  /** where the storage adapter keeps it */
  key: string;
  url: string;
  filename: string;
  mime: string;
  size: number;
  width: number;
  height: number;
  alt: string;
  createdAt: string;
  createdBy: string;
}

export interface CounterRecord {
  id: string;
  value: number;
}

/** Every collection, by name. */
export interface Schema {
  staff: StaffRecord;
  customers: CustomerRecord;
  sessions: SessionRecord;
  tokens: TokenRecord;
  rateLimits: RateLimitRecord;
  audit: AuditRecord;
  products: ProductRecord;
  collections: CollectionRecord;
  categories: CategoryRecord;
  stockMovements: StockMovementRecord;
  orders: OrderRecord;
  coupons: CouponRecord;
  messages: MessageRecord;
  subscribers: SubscriberRecord;
  testimonials: TestimonialRecord;
  faq: FaqRecord;
  pages: PageRecord;
  settings: SettingsRecord;
  outbox: OutboxRecord;
  media: MediaRecord;
  counters: CounterRecord;
}

export type CollectionName = keyof Schema;

/**
 * Fields that must be unique within a collection (besides `id`). The storage adapter enforces them, so two people
 * registering the same email in the same instant cannot both succeed. In SQL these become UNIQUE indexes.
 */
export const UNIQUE_FIELDS: { [K in CollectionName]?: ReadonlyArray<keyof Schema[K] & string> } = {
  staff: ["email"],
  customers: ["email"],
  sessions: ["tokenHash"],
  tokens: ["tokenHash"],
  products: ["slug"],
  coupons: ["code"],
  orders: ["number"],
  subscribers: ["email"],
};

export const COLLECTION_NAMES: CollectionName[] = [
  "staff", "customers", "sessions", "tokens", "rateLimits", "audit", "products", "collections", "categories", "stockMovements",
  "orders", "coupons", "messages", "subscribers", "testimonials", "faq", "pages", "settings", "outbox", "media", "counters",
];

export type { Address, PaymentMethodId };
