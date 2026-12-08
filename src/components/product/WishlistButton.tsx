"use client";

import { Heart } from "lucide-react";
import { useHydrated } from "@/hooks/useHydrated";
import { cn } from "@/lib/cn";
import { useWishlistActions } from "@/components/shopper/ShopperProvider";
import { useWishlistStore } from "@/store/useShopperStore";
import { useUIStore } from "@/store/useUIStore";

/** Heart toggle. `variant="icon"` is the small corner button on cards; `variant="label"` is the text button on the product page. */
export function WishlistButton({ productId, name, variant = "icon", className }: { productId: string; name: string; variant?: "icon" | "label"; className?: string }) {
  const hydrated = useHydrated();
  const saved = useWishlistStore((s) => hydrated && s.ids.includes(productId));
  const { toggle } = useWishlistActions();
  const pushToast = useUIStore((s) => s.pushToast);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const now = toggle(productId);
    pushToast(now ? `${name} saved to your wishlist` : `${name} removed from your wishlist`, { tone: "info", action: now ? { label: "View wishlist", href: "/wishlist" } : undefined });
  };

  const heart = <Heart className={cn("h-[1.1rem] w-[1.1rem] transition-all duration-500", saved && "fill-flag text-flag")} strokeWidth={1.5} aria-hidden="true" />;

  if (variant === "label") {
    return (
      <button type="button" onClick={onClick} aria-pressed={saved} className={cn("btn btn-ghost", className)}>
        {heart}
        <span>{saved ? "Saved" : "Save"}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={cn("grid h-10 w-10 place-items-center rounded-full bg-white/95 text-fg shadow-paper backdrop-blur-sm transition-transform duration-300 hover:scale-110", className)}
    >
      {heart}
    </button>
  );
}
