"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ShoppingBag, X } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { QtyStepper } from "@/components/product/QtyStepper";
import { Pennant } from "@/components/ui/Pennant";
import { TLink } from "@/components/shell/Transition";
import { useCartPricing } from "@/lib/commerce/live";
import { useStock } from "@/lib/commerce/useAddToBag";
import { MAX_QTY } from "@/lib/commerce/pricing";
import { trapFocus } from "@/lib/focus";
import { formatPKR } from "@/lib/format";
import { lockScroll, unlockScroll } from "@/lib/scroll";
import { cn } from "@/lib/cn";
import { useCartStore } from "@/store/useCartStore";

/** The bag, as a drawer. Opens when something is added; the full bag page has the same lines with more room. */
export function CartDrawer() {
  const open = useCartStore((s) => s.drawerOpen);
  const setOpen = useCartStore((s) => s.setDrawerOpen);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const pricing = useCartPricing();
  const stock = useStock();
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);

  // never keep the drawer over the bag or checkout pages
  useEffect(() => {
    if (pathname === "/cart" || pathname === "/checkout") setOpen(false);
  }, [pathname, setOpen]);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    const panel = panelRef.current;
    const t = window.setTimeout(() => panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true }), 380);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "Tab" && panel) trapFocus(e, panel);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      unlockScroll();
    };
  }, [open, setOpen]);

  const close = () => setOpen(false);
  const threshold = useCatalog().settings.freeShippingThreshold;
  const progress = threshold > 0 ? Math.min(1, pricing.subtotal / threshold) : 1;
  const empty = pricing.ready && pricing.lines.length === 0;

  return (
    <div className={cn("fixed inset-0 z-[85]", !open && "pointer-events-none")} aria-hidden={!open} inert={!open}>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close bag"
        onClick={close}
        className={cn("absolute inset-0 bg-fg/35 backdrop-blur-sm transition-opacity duration-500", open ? "opacity-100" : "opacity-0")}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Your bag"
        className={cn(
          "absolute inset-y-0 right-0 flex w-[min(30rem,100vw)] flex-col overflow-hidden bg-bg text-fg shadow-lift ring-1 ring-fg/10 transition-transform duration-[650ms] [transition-timing-function:var(--ease-out-expo)] max-sm:rounded-l-[2rem] sm:inset-y-3 sm:right-3 sm:w-[min(29rem,calc(100vw-1.5rem))] sm:rounded-[2rem]",
          open ? "translate-x-0" : "translate-x-[calc(100%+1.5rem)]"
        )}
      >
        <header className="flex items-center justify-between px-6 pb-3 pt-6">
          <h2 className="display-sm">
            Your bag <span className="micro tnum ml-1 align-middle">({pricing.itemCount})</span>
          </h2>
          <button type="button" onClick={close} aria-label="Close bag" className="grid h-10 w-10 place-items-center rounded-full bg-fg text-bg transition-transform hover:rotate-90" data-autofocus>
            <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </header>

        {empty ? (
          <div className="grid flex-1 place-content-center justify-items-center gap-6 px-8 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-full bg-fg/[0.06]">
              <ShoppingBag className="h-6 w-6" strokeWidth={1.4} aria-hidden="true" />
            </span>
            <div>
              <p className="display-sm">Nothing in the bag yet.</p>
              <p className="lead mt-3">Start with the one everyone asks about.</p>
            </div>
            <TLink href="/shop" onClick={close} className="btn btn-solid">
              Shop the collection
            </TLink>
          </div>
        ) : (
          <>
            {threshold > 0 && (
            <div className="mx-5 mb-1 rounded-[1.4rem] bg-surface px-5 py-4 shadow-paper ring-1 ring-fg/5">
              <p className="micro flex items-center gap-2 text-fg">
                <Pennant className="h-3 w-auto text-flag" />
                {pricing.freeShippingRemaining > 0 ? (
                  <span>
                    Add <strong className="tnum font-semibold">{formatPKR(pricing.freeShippingRemaining)}</strong> for free delivery
                  </span>
                ) : (
                  <span>Free standard delivery unlocked</span>
                )}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-fg/10">
                <div className="h-full origin-left rounded-full bg-flag transition-transform duration-700 [transition-timing-function:var(--ease-out-expo)]" style={{ transform: `scaleX(${progress})` }} />
              </div>
            </div>
            )}

            <ul className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-5 py-3" data-lenis-prevent>
              {pricing.lines.map((l) => (
                <li key={l.key} className="grid grid-cols-[5.5rem_1fr] gap-4 rounded-[1.4rem] bg-surface p-3 shadow-paper ring-1 ring-fg/5">
                  <TLink href={`/product/${l.product.slug}`} onClick={close} className="relative block aspect-[3/4] overflow-hidden rounded-2xl" style={{ background: l.product.wash }}>
                    <ProductImage product={l.product} sizes="120px" />
                  </TLink>
                  <div className="flex min-w-0 flex-col">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <TLink href={`/product/${l.product.slug}`} onClick={close} className="display-sm block truncate">
                          {l.product.name}
                        </TLink>
                        <p className="micro mt-1">
                          {l.product.concentration}
                          {l.variantLabel ? ` · ${l.variantLabel}` : ""}
                        </p>
                      </div>
                      <Price price={l.total} compareAt={l.compareAt ? l.compareAt * l.quantity : undefined} size="sm" />
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <QtyStepper size="sm" value={l.quantity} max={Math.min(MAX_QTY, Math.max(1, l.available))} label={`${l.product.name} quantity`} onChange={(n) => setQuantity(l.key, n, stock)} />
                      <button type="button" onClick={() => removeLine(l.key)} className="micro text-muted underline-offset-4 hover:text-fg hover:underline">
                        Remove
                      </button>
                    </div>
                    {l.quantity >= l.available && l.available <= 5 && <p className="micro mt-2 text-amber">Only {l.available} left</p>}
                  </div>
                </li>
              ))}
            </ul>

            <footer className="rounded-t-[1.75rem] bg-surface px-6 py-6 shadow-[0_-18px_40px_-28px_rgb(60_40_16/0.3)]">
              <dl className="flex items-baseline justify-between">
                <dt className="eyebrow">Subtotal</dt>
                <dd className="display-sm tnum">{formatPKR(pricing.subtotal)}</dd>
              </dl>
              <p className="micro mt-2">Delivery and any code are applied at checkout. Pay on delivery or by bank transfer.</p>
              <div className="mt-5 grid gap-3">
                <TLink href="/checkout" onClick={close} className="btn btn-flag btn-lg w-full">
                  Checkout
                </TLink>
                <TLink href="/cart" onClick={close} className="btn btn-ghost w-full">
                  View bag
                </TLink>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
