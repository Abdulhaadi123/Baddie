"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PRODUCT_BY_ID } from "@/data/catalog";
import type { DeliveryId } from "@/data/store";
import { MAX_QTY, lineKey, unitsLeft } from "@/lib/commerce/pricing";
import { useInventoryStore } from "./useInventoryStore";

export interface CartLine {
  key: string;
  productId: string;
  variantId?: string;
  quantity: number;
}

export type AddResult = { ok: true; capped: boolean; key: string } | { ok: false; reason: "unknown" | "sold-out" };

interface CartState {
  lines: CartLine[];
  couponCode: string | null;
  delivery: DeliveryId;
  giftWrap: boolean;
  giftNote: string;
  drawerOpen: boolean;
  /** id of the last product added (drives the toast and the header pulse) */
  lastAddedId: string | null;
  /** increments on every add so the header bag can re-trigger its pulse */
  pulse: number;

  addItem: (productId: string, opts?: { variantId?: string; quantity?: number }) => AddResult;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  clear: () => void;
  applyCoupon: (code: string) => void;
  removeCoupon: () => void;
  setDelivery: (id: DeliveryId) => void;
  setGiftWrap: (v: boolean) => void;
  setGiftNote: (v: string) => void;
  setDrawerOpen: (open: boolean) => void;
}

/** Units that can still be bought: the sample stock minus what this browser has already ordered. */
export function availableFor(productId: string, variantId?: string): number {
  const product = PRODUCT_BY_ID[productId];
  if (!product) return 0;
  const base = unitsLeft(product, useInventoryStore.getState().sold);
  const option = product.variants?.options.find((o) => o.id === variantId);
  return option?.stock !== undefined ? Math.min(option.stock, base) : base;
}

/** Every line carries a size, so the PDP and quick-add on a card agree on the key. */
export function resolveVariant(productId: string, variantId?: string): string | undefined {
  const options = PRODUCT_BY_ID[productId]?.variants?.options;
  if (!options?.length) return undefined;
  return options.some((o) => o.id === variantId) ? variantId : options[0].id;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      couponCode: null,
      delivery: "standard",
      giftWrap: false,
      giftNote: "",
      drawerOpen: false,
      lastAddedId: null,
      pulse: 0,

      addItem: (productId, opts = {}) => {
        if (!PRODUCT_BY_ID[productId]) return { ok: false, reason: "unknown" };
        const variantId = resolveVariant(productId, opts.variantId);
        const avail = availableFor(productId, variantId);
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
            lines: existing
              ? s.lines.map((l) => (l.key === key ? { ...l, quantity: next } : l))
              : [...s.lines, { key, productId, variantId, quantity: next }],
          };
        });
        return { ok: true, capped, key };
      },
      setQuantity: (key, quantity) =>
        set((s) => ({
          lines: s.lines
            .map((l) => {
              if (l.key !== key) return l;
              const cap = Math.min(MAX_QTY, Math.max(1, availableFor(l.productId, l.variantId)));
              return { ...l, quantity: Math.max(0, Math.min(cap, Math.floor(quantity))) };
            })
            .filter((l) => l.quantity > 0),
        })),
      removeLine: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
      clear: () => set({ lines: [], couponCode: null, giftNote: "", giftWrap: false }),
      applyCoupon: (code) => set({ couponCode: code.trim().toUpperCase() || null }),
      removeCoupon: () => set({ couponCode: null }),
      setDelivery: (delivery) => set({ delivery }),
      setGiftWrap: (giftWrap) => set({ giftWrap }),
      setGiftNote: (giftNote) => set({ giftNote: giftNote.slice(0, 160) }),
      setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
    }),
    {
      name: "baddie-cart-v1",
      version: 1,
      partialize: (s) => ({
        lines: s.lines,
        couponCode: s.couponCode,
        delivery: s.delivery,
        giftWrap: s.giftWrap,
        giftNote: s.giftNote,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CartState>;
        const lines = Array.isArray(p.lines)
          ? p.lines.filter((l): l is CartLine => !!l && typeof l.productId === "string" && l.quantity > 0 && !!PRODUCT_BY_ID[l.productId])
          : [];
        return { ...current, ...p, lines };
      },
    }
  )
);
