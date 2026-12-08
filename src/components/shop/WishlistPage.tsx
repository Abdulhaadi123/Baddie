"use client";

import { useState } from "react";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { ProductCard } from "@/components/product/ProductCard";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { useHydrated } from "@/hooks/useHydrated";
import { useLiveProducts } from "@/lib/commerce/live";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { plural } from "@/lib/format";
import { useCartStore } from "@/store/useCartStore";
import { useWishlistActions } from "@/components/shopper/ShopperProvider";
import { useWishlistStore } from "@/store/useShopperStore";
import { useUIStore } from "@/store/useUIStore";

/** Everything the shopper has hearted, as the same tiles as the shop, with a way to move the lot into the bag. */
export function WishlistPage() {
  const hydrated = useHydrated();
  const ids = useWishlistStore((s) => s.ids);
  const { clear } = useWishlistActions();
  const products = useLiveProducts(hydrated ? ids : []);
  const addToBag = useAddToBag();
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const pushToast = useUIStore((s) => s.pushToast);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!hydrated) {
    return (
      <div className="page-container py-10" aria-busy="true">
        <div className="grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          ))}
        </div>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<Heart strokeWidth={1.4} />} title="Nothing saved yet" text="Tap the heart on any fragrance and it waits for you here, on this device.">
          <TLink href="/shop" className="btn btn-solid btn-lg">
            Shop all fragrances
          </TLink>
          <TLink href="/shop?list=best" className="btn btn-ghost btn-lg">
            Best sellers
          </TLink>
        </EmptyState>
      </div>
    );
  }

  const available = products.filter((p) => p.stock > 0);
  const addAll = () => {
    let added = 0;
    for (const p of available) if (addToBag(p.id, { openDrawer: false }).ok) added += 1;
    if (added) {
      setDrawerOpen(true);
      pushToast(`${plural(added, "fragrance")} added to your bag`);
    }
  };

  return (
    <section className="page-container pb-16 pt-6 lg:pb-24" aria-label="Saved fragrances">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="micro" role="status">
          {plural(products.length, "fragrance")} saved · {available.length === products.length ? "all in stock" : `${available.length} in stock`}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          {available.length > 0 && (
            <button type="button" onClick={addAll} className="btn btn-solid btn-sm">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Add {available.length === 1 ? "it" : "all"} to bag
            </button>
          )}
          {confirmClear ? (
            <>
              <button
                type="button"
                className="btn btn-flag btn-sm"
                onClick={() => {
                  clear();
                  setConfirmClear(false);
                }}
              >
                Yes, clear the list
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear list
            </button>
          )}
        </div>
      </div>
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 lg:grid-cols-3 xl:grid-cols-4">
        {products.map((p, i) => (
          <li key={p.id}>
            <ProductCard product={p} index={i} priority={i < 4} />
          </li>
        ))}
      </ul>
    </section>
  );
}
