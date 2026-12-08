/** Where things are. Used by the header, menu overlay, footer and sitemap. */

/** Which product a menu line shows beside it. It follows the catalogue (see `previewFor` in lib/commerce/picks.ts), not fixed product ids. */
export type PreviewKey = "hero" | "women" | "men" | "unisex" | "collections" | "best" | "new" | "unbox" | "about";

export const MENU_LINKS: readonly { href: string; label: string; blurb: string; num: string; preview: PreviewKey }[] = [
  { href: "/shop", label: "Shop all", blurb: "Every fragrance, filtered your way.", num: "01", preview: "hero" },
  { href: "/shop?gender=women", label: "Women", blurb: "Bold florals, warm amber, glossy gourmands.", num: "02", preview: "women" },
  { href: "/shop?gender=men", label: "Men", blurb: "Smoke, leather, cedar and cold water.", num: "03", preview: "men" },
  { href: "/shop?gender=unisex", label: "Unisex", blurb: "No rules about who wears what.", num: "04", preview: "unisex" },
  { href: "/collections", label: "Collections", blurb: "Curated by mood, moment and bottle.", num: "05", preview: "collections" },
  { href: "/shop?list=best", label: "Best sellers", blurb: "What everyone keeps reordering.", num: "06", preview: "best" },
  { href: "/shop?list=new", label: "New arrivals", blurb: "Fresh warnings, just in.", num: "07", preview: "new" },
  { href: "/unbox", label: "The unboxing", blurb: "Open a BADDIE box in 3D. Slowly.", num: "08", preview: "unbox" },
  { href: "/about", label: "Our story", blurb: "Who we are and why we do this.", num: "09", preview: "about" },
];

/**
 * The desktop navigation row. `mega` names the dropdown panel that opens under an item; `show` is how wide the screen has
 * to be before the item gets room in the single-row header (everything is also in the Menu overlay and the footer).
 */
export const HEADER_NAV = [
  { id: "shop", label: "Shop", href: "/shop", mega: true, show: "always" },
  { id: "women", label: "Women", href: "/shop?gender=women", mega: true, show: "always" },
  { id: "men", label: "Men", href: "/shop?gender=men", mega: true, show: "always" },
  { id: "unisex", label: "Unisex", href: "/shop?gender=unisex", mega: true, show: "always" },
  { id: "collections", label: "Collections", href: "/collections", mega: true, show: "always" },
  { id: "all", label: "All fragrances", href: "/shop", show: "ultra" },
  { id: "best", label: "Best sellers", href: "/shop?list=best", show: "wide" },
  { id: "new", label: "New arrivals", href: "/shop?list=new", show: "wide" },
  { id: "story", label: "Our story", href: "/about", show: "wide" },
] as const;
export type MegaId = Extract<(typeof HEADER_NAV)[number], { mega: true }>["id"];

export const QUICK_LINKS = [
  { href: "/track-order", label: "Track an order" },
  { href: "/wishlist", label: "Wishlist" },
  { href: "/account", label: "My account" },
  { href: "/faq", label: "FAQ" },
  { href: "/shipping", label: "Shipping" },
  { href: "/returns", label: "Returns" },
  { href: "/contact", label: "Contact" },
] as const;

/** Search suggestions that are about scent, not about a particular product. The search box adds the best sellers' names in front. */
export const POPULAR_SEARCHES = ["Amber", "Woody", "Fresh", "Floral", "Roll-on", "Gift"];

/**
 * Pages where people fill in forms and manage orders. They stay calm and instant: no page curtain, no smooth
 * scrolling, no custom cursor. Everywhere else the full BADDIE feel is on.
 */
export const CALM_ROUTES = ["/cart", "/checkout", "/order-confirmation", "/track-order", "/account", "/login", "/register", "/forgot-password"];
export const isCalmRoute = (path: string) => CALM_ROUTES.some((r) => path === r || path.startsWith(`${r}/`));

/** Pages that open with a full-bleed scene that slides under the floating header; every other page gets a spacer. */
export const FULL_BLEED_ROUTES = ["/", "/unbox"];
export const isFullBleedRoute = (path: string) => FULL_BLEED_ROUTES.some((r) => path === r);

export const PAGE_LABELS: Record<string, string> = {
  "/": "BADDIE",
  "/shop": "The Shop",
  "/unbox": "The Unboxing",
  "/about": "The House",
  "/faq": "FAQ",
  "/contact": "Contact",
};

export function pageNameFor(pathname: string): string {
  if (PAGE_LABELS[pathname]) return PAGE_LABELS[pathname];
  if (pathname.startsWith("/product/")) return "The Shop";
  return "BADDIE";
}
