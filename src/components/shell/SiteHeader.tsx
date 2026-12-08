"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Heart, Menu as MenuIcon, Search, ShoppingBag, User, X } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { isFullBleedRoute } from "@/data/nav";
import { useHydrated } from "@/hooks/useHydrated";
import { useCartPricing } from "@/lib/commerce/live";
import { cn } from "@/lib/cn";
import { formatPKR } from "@/lib/format";
import { useShopper } from "@/components/shopper/ShopperProvider";
import { useCartStore } from "@/store/useCartStore";
import { useWishlistStore } from "@/store/useShopperStore";
import { useUIStore } from "@/store/useUIStore";
import { AnnouncementBar, useAnnouncement } from "./AnnouncementBar";
import { HeaderNav } from "./MegaMenu";
import { SearchBox } from "./SearchBox";
import { TLink } from "./Transition";

function IconLink({ href, label, count, children, className }: { href: string; label: string; count?: number; children: React.ReactNode; className?: string }) {
  return (
    <TLink href={href} aria-label={label} className={cn("relative grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-fg/[0.08]", className)}>
      {children}
      {!!count && count > 0 && (
        <span className="tnum absolute -right-0.5 -top-0.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-flag px-1 font-display text-[0.62rem] font-extrabold leading-none text-white ring-2 ring-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </TLink>
  );
}

/**
 * The floating pill: wordmark, the way into the shop (with mega menus), search, account, wishlist, the bag and the full
 * menu. It slides away while you read down and returns on any scroll up, and tells sticky toolbars elsewhere on the page
 * where it is through `data-chrome` on <html>. Search drops out under the pill, with suggestions as you type.
 */
export function SiteHeader({ closedAnnouncement = "" }: { closedAnnouncement?: string }) {
  const pathname = usePathname();
  const announcement = useAnnouncement(closedAnnouncement);
  const hydrated = useHydrated();
  const headerRef = useRef<HTMLElement>(null);
  const menuOpen = useUIStore((s) => s.menuOpen);
  const setMenuOpen = useUIStore((s) => s.setMenuOpen);
  const searchOpen = useUIStore((s) => s.searchOpen);
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const pulse = useCartStore((s) => s.pulse);
  const totals = useCartPricing();
  const wishCount = useWishlistStore((s) => (hydrated ? s.ids.length : 0));
  const profile = useShopper();

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const bagRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY.current;
      setScrolled(y > 24);
      if (y < 160) setHidden(false);
      else if (dy > 6) setHidden(true);
      else if (dy < -6) setHidden(false);
      if (Math.abs(dy) > 6) lastY.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  const away = hidden && !menuOpen && !searchOpen;
  useEffect(() => {
    document.documentElement.setAttribute("data-chrome", away ? "hidden" : "shown");
  }, [away]);

  // the bag gives a small nudge whenever something is added
  useEffect(() => {
    if (!pulse) return;
    bagRef.current?.animate([{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(0.16,1,0.3,1)" });
  }, [pulse]);

  // a page change closes search
  useEffect(() => {
    setSearchOpen(false);
  }, [pathname, setSearchOpen]);

  // "/" and Ctrl/Cmd+K open search from anywhere that isn't a text field; Escape and a click elsewhere close it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape" && useUIStore.getState().searchOpen) {
        setSearchOpen(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (useUIStore.getState().searchOpen && headerRef.current && !headerRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [setSearchOpen]);

  const signedIn = !!profile;
  const count = hydrated ? totals.itemCount : 0;

  return (
    <>
      {announcement.visible && <AnnouncementBar announcement={announcement} away={away} />}
      <header ref={headerRef} style={{ top: "var(--bar-h)" }} className={cn("fixed inset-x-0 z-[65] px-3 pt-3 transition-transform duration-500 ease-out-expo sm:px-5 sm:pt-4", away ? "-translate-y-[150%]" : "translate-y-0")}>
        <div
          className={cn(
            "relative mx-auto flex max-w-[calc(var(--content-max)+var(--gutter)*2)] items-center justify-between gap-3 rounded-full py-2 pl-5 pr-2 shadow-paper ring-1 ring-fg/10 backdrop-blur-xl transition-colors duration-500 sm:pl-7",
            scrolled || menuOpen || searchOpen ? "bg-white/95" : "bg-white/80"
          )}
        >
          <TLink href="/" aria-label="BADDIE, home" className="shrink-0 rounded-full py-2 pr-1" data-cursor="Home">
            <Wordmark label={null} className="h-[1.1rem] w-auto text-fg sm:h-[1.3rem]" />
          </TLink>

          <HeaderNav />

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label={searchOpen ? "Close search" : "Search fragrances"}
              aria-expanded={searchOpen}
              className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-fg/[0.08]"
            >
              {searchOpen ? <X className="h-5 w-5" strokeWidth={1.7} /> : <Search className="h-5 w-5" strokeWidth={1.7} />}
            </button>

            <IconLink href={signedIn ? "/account" : "/login"} label={signedIn ? `Your account, ${profile?.name}` : "Log in or create an account"} className="max-sm:hidden">
              {signedIn && profile ? (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-fg font-display text-sm font-extrabold text-bg">{profile.name.trim()[0]?.toUpperCase()}</span>
              ) : (
                <User className="h-5 w-5" strokeWidth={1.7} />
              )}
            </IconLink>

            <IconLink href="/wishlist" label={`Wishlist, ${wishCount} saved`} count={wishCount} className="max-sm:hidden">
              <Heart className="h-5 w-5" strokeWidth={1.7} />
            </IconLink>

            <button
              ref={bagRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={count ? `Open bag, ${count} ${count === 1 ? "item" : "items"}` : "Open bag"}
              className="group relative ml-1 flex h-11 items-center gap-2.5 rounded-full bg-flag pl-3.5 pr-2.5 font-display text-sm font-bold text-white shadow-[0_10px_20px_-12px_rgb(212_31_39/0.8)] transition-transform duration-300 hover:scale-105"
              data-cursor="Open"
            >
              <ShoppingBag className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.8} aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">{count ? formatPKR(totals.subtotal) : "Bag"}</span>
              <span className={cn("tnum grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs transition-colors", count > 0 ? "bg-white text-flag-deep" : "bg-white/25 text-white")}>{count}</span>
            </button>

            <button
              id="menu-button"
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              className="ml-1 inline-flex h-11 items-center gap-2 rounded-full bg-fg px-4 font-display text-sm font-bold text-bg transition-transform hover:scale-[1.03] active:scale-95"
              data-cursor="Menu"
            >
              <span className="hidden sm:inline">{menuOpen ? "Close" : "Menu"}</span>
              <span className="sr-only sm:hidden">{menuOpen ? "Close menu" : "Open menu"}</span>
              {menuOpen ? <X className="h-4 w-4" strokeWidth={2} /> : <MenuIcon className="h-4 w-4" strokeWidth={2} />}
            </button>
          </div>
        </div>

        {/* search: drops out under the pill */}
        {searchOpen && (
          <div className="mx-auto mt-2 max-w-[calc(var(--content-max)+var(--gutter)*2)]">
            <div className="mx-auto max-w-2xl rounded-[2rem] bg-white p-3 shadow-lift ring-1 ring-fg/10">
              <SearchBox autoFocus onDone={() => setSearchOpen(false)} />
            </div>
          </div>
        )}
      </header>
      {/* pages that don't open with a full-bleed scene start below the fixed header */}
      {!isFullBleedRoute(pathname) && <div aria-hidden="true" style={{ height: "var(--header-h)" }} />}
    </>
  );
}
