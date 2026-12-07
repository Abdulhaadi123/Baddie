import type { ReactNode } from "react";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { QuickView } from "@/components/product/QuickView";
import { Cursor } from "./Cursor";
import { Loader } from "./Loader";
import { MenuOverlay } from "./MenuOverlay";
import { RevealManager } from "./RevealManager";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { SmoothScroll } from "./SmoothScroll";
import { Toaster } from "./Toaster";
import { TransitionProvider } from "./Transition";

/** Everything that stays put while store pages change. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <TransitionProvider>
      <Loader />
      <SiteHeader />
      <MenuOverlay />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter />
      <CartDrawer />
      <QuickView />
      <Toaster />
      <Cursor />
      <SmoothScroll />
      <RevealManager />
    </TransitionProvider>
  );
}
