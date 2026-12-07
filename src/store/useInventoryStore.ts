"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface InventoryState {
  /**
   * Units sold from the SAMPLE stock figures, in this browser only. It lets the demo show "only 3 left" after a purchase
   * and block over-ordering. With a real backend, stock lives on the server and this store goes away.
   */
  sold: Record<string, number>;
  /** positive = units sold, negative = put back (cancelled order) */
  adjust: (productId: string, units: number) => void;
  reset: () => void;
}

export const useInventoryStore = create<InventoryState>()(
  persist(
    (set) => ({
      sold: {},
      adjust: (productId, units) =>
        set((s) => {
          const next = Math.max(0, (s.sold[productId] ?? 0) + units);
          const sold = { ...s.sold };
          if (next === 0) delete sold[productId];
          else sold[productId] = next;
          return { sold };
        }),
      reset: () => set({ sold: {} }),
    }),
    { name: "baddie-inventory-v1", version: 1 }
  )
);
