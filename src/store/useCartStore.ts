"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PublicCoupon } from "@/lib/commerce/coupons";
import { MAX_QTY, lineKey } from "@/lib/commerce/pricing";
import type { DeliveryId } from "@/lib/store-settings";

export interface CartLine {
  key: string;
  productId: string;
  variantId?: string;
  quantity: number;
}

export type AddResult = { ok: true; capped: boolean; key: string } | { ok: false; reason: "unknown" | "sold-out" };

/** What the bag needs to know about the live catalogue (the browser's `useCatalog()` provides it). */
export interface Stock {
  has: (productId: string) => boolean;
  stockOf: (productId: string, variantId?: string) => number;
  resolveVariant: (productId: string, variantId?: string) => string | undefined;
}

interface CartState {
  lines: CartLine[];
  /** a code the server has accepted (it is checked again when the order is placed) */
  coupon: PublicCoupon | null;
  delivery: DeliveryId;
  giftWrap: boolean;
  giftNote: string;
  drawerOpen: boolean;
  /** id of the last product added (drives the toast and the header pulse) */
  lastAddedId: string | null;
  /** increments on every add so the header bag can re-trigger its pulse */
  pulse: number;

  addItem: (productId: string, opts: { variantId?: string; quantity?: number } | undefined, stock: Stock) => AddResult;
  setQuantity: (key: string, quantity: number, stock: Stock) => void;
  removeLine: (key: string) => void;
  /** drops lines for products or sizes that no longer exist */
  prune: (isValid: (productId: string, variantId?: string) => boolean) => void;
  clear: () => void;
  applyCoupon: (coupon: PublicCoupon) => void;
  removeCoupon: () => void;
  setDelivery: (id: DeliveryId) => void;
  setGiftWrap: (v: boolean) => void;
  setGiftNote: (v: string) => void;
  setDrawerOpen: (open: boolean) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      coupon: null,
      delivery: "standard",
      giftWrap: false,
      giftNote: "",
      drawerOpen: false,
      lastAddedId: null,
      pulse: 0,

      addItem: (productId, opts = {}, stock) => {
        if (!stock.has(productId)) return { ok: false, reason: "unknown" };
        const variantId = stock.resolveVariant(productId, opts.variantId);
        const avail = stock.stockOf(productId, variantId);
        if (avail <= 0) return { ok: false, reason: "sold-out" };
        const key = lineKey(productId, variantId);
        const add = Math.max(1, Math.floor(opts.quantity ?? 1));
        const cap = Math.min(MAX_QTY, avail);
        let capped = false;
        set((s) => {
          const existing = s.lines.find((l) => l.key === key);
          const next = Math.min(cap, (existing?.quantity ?? 0) + add);
          capped = (existing?.quantity ?? 0) + add > cap;
          return {
            lastAddedId: productId,
            pulse: s.pulse + 1,
            lines: existing ? s.lines.map((l) => (l.key === key ? { ...l, quantity: next } : l)) : [...s.lines, { key, productId, variantId, quantity: next }],
          };
        });
        return { ok: true, capped, key };
      },
      setQuantity: (key, quantity, stock) =>
        set((s) => ({
          lines: s.lines
            .map((l) => {
              if (l.key !== key) return l;
              const cap = Math.min(MAX_QTY, Math.max(1, stock.stockOf(l.productId, l.variantId)));
              return { ...l, quantity: Math.max(0, Math.min(cap, Math.floor(quantity))) };
            })
            .filter((l) => l.quantity > 0),
        })),
      removeLine: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
      prune: (isValid) =>
        set((s) => {
          const lines = s.lines.filter((l) => isValid(l.productId, l.variantId));
          return lines.length === s.lines.length ? s : { lines };
        }),
      clear: () => set({ lines: [], coupon: null, giftNote: "", giftWrap: false }),
      applyCoupon: (coupon) => set({ coupon }),
      removeCoupon: () => set({ coupon: null }),
      setDelivery: (delivery) => set({ delivery }),
      setGiftWrap: (giftWrap) => set({ giftWrap }),
      setGiftNote: (giftNote) => set({ giftNote: giftNote.slice(0, 160) }),
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
    }),
    {
      name: "baddie-cart-v2",
      version: 2,
      partialize: (s) => ({ lines: s.lines, coupon: s.coupon, delivery: s.delivery, giftWrap: s.giftWrap, giftNote: s.giftNote }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CartState>;
        const lines = Array.isArray(p.lines) ? p.lines.filter((l): l is CartLine => !!l && typeof l.productId === "string" && l.quantity > 0) : [];
        return { ...current, ...p, lines };
      },
    }
  )
);
