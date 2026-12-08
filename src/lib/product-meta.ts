import type { ProductStatus } from "@/server/db/schema";

/** Small lists the product screens and the product service both need. Plain data, so the browser can import it too. */

export const PRODUCT_STATUSES: { id: ProductStatus; label: string; blurb: string }[] = [
  { id: "active", label: "On sale", blurb: "Visible in the shop and can be bought." },
  { id: "draft", label: "Draft", blurb: "Hidden while you set it up." },
  { id: "archived", label: "Archived", blurb: "Hidden, kept for the record. Past orders still show it." },
];

export const TRIMS = ["chrome", "gold", "black", "rose"] as const;
export type Trim = (typeof TRIMS)[number];

export const TRIM_LABELS: Record<Trim, string> = { chrome: "Chrome", gold: "Gold", black: "Black", rose: "Rose gold" };

export const KIND_LABELS = { fragrance: "Single fragrance", "gift-set": "Gift set", "discovery-set": "Discovery set" } as const;

export type StockReason = "sale" | "cancellation" | "restock" | "correction" | "damaged" | "return" | "initial";

/** The reasons a person can give when changing a count by hand (sales and cancellations are logged by the shop itself). */
export const STOCK_REASONS: { id: StockReason; label: string; sign: "add" | "remove" | "either" }[] = [
  { id: "restock", label: "New stock arrived", sign: "add" },
  { id: "return", label: "Returned by a customer", sign: "add" },
  { id: "damaged", label: "Damaged or lost", sign: "remove" },
  { id: "correction", label: "Count correction", sign: "either" },
];

/** Every reason a movement can carry, in words, for the history tables. */
export const MOVEMENT_LABELS: Record<StockReason, string> = {
  sale: "Sold",
  cancellation: "Order cancelled",
  restock: "New stock arrived",
  correction: "Count correction",
  damaged: "Damaged or lost",
  return: "Returned by a customer",
  initial: "Opening stock",
};
