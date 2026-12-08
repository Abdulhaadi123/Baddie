"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { clearWishlistAction, setWishlistedAction, syncWishlistAction } from "@/app/(store)/account/actions";
import { useWishlistStore } from "@/store/useShopperStore";

/** What the browser is told about the signed-in shopper: their own details only, never anything secret. */
export interface Shopper {
  id: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  wishlist: string[];
}

const ShopperContext = createContext<Shopper | null>(null);

/** The signed-in shopper, or null for a guest. Decided on the server for every request, so it is right from the first paint. */
export const useShopper = () => useContext(ShopperContext);

/**
 * Keeps the hearts in step with the account. A guest's list lives in this browser. When someone signs in, whatever they
 * hearted as a guest is added to their saved list (and the combined list replaces the local one); while signed in, every
 * tap is also saved on the server; on signing out the local copy is cleared so a shared device does not show it.
 */
function WishlistSync({ shopper }: { shopper: Shopper | null }) {
  const id = shopper?.id ?? null;
  const saved = useRef(shopper?.wishlist ?? []);
  saved.current = shopper?.wishlist ?? [];
  const previous = useRef<string | null>(null);

  useEffect(() => {
    const store = useWishlistStore.getState();
    if (id) {
      const local = store.ids;
      if (local.some((x) => !saved.current.includes(x))) {
        void syncWishlistAction(local)
          .then((merged) => merged && useWishlistStore.getState().replace(merged))
          .catch(() => {});
      } else {
        store.replace(saved.current);
      }
    } else if (previous.current) {
      store.clear();
    }
    previous.current = id;
  }, [id]);

  return null;
}

export function ShopperProvider({ shopper, children }: { shopper: Shopper | null; children: ReactNode }) {
  return (
    <ShopperContext.Provider value={shopper}>
      <WishlistSync shopper={shopper} />
      {children}
    </ShopperContext.Provider>
  );
}

/** Requests that are still on their way. The server's list is only applied once the last one has landed, so a quick second tap never flickers back. */
let inFlight = 0;

/** Heart, un-heart and clear, saved to the account when someone is signed in. */
export function useWishlistActions() {
  const signedIn = !!useShopper();

  const send = useCallback(
    (request: () => Promise<string[] | null>) => {
      if (!signedIn) return;
      inFlight += 1;
      void request()
        .then((list) => {
          if (inFlight === 1 && list) useWishlistStore.getState().replace(list);
        })
        .catch(() => {})
        .finally(() => {
          inFlight -= 1;
        });
    },
    [signedIn]
  );

  const toggle = useCallback(
    (productId: string): boolean => {
      const now = useWishlistStore.getState().toggle(productId);
      send(() => setWishlistedAction(productId, now));
      return now;
    },
    [send]
  );
  const remove = useCallback(
    (productId: string) => {
      useWishlistStore.getState().remove(productId);
      send(() => setWishlistedAction(productId, false));
    },
    [send]
  );
  const clear = useCallback(() => {
    useWishlistStore.getState().clear();
    send(() => clearWishlistAction());
  }, [send]);

  return { toggle, remove, clear };
}
