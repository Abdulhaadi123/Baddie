"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { TLink } from "@/components/shell/Transition";
import { PRODUCT_BY_ID } from "@/data/catalog";
import { useLiveProduct } from "@/lib/commerce/live";
import { MAX_QTY } from "@/lib/commerce/pricing";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { trapFocus } from "@/lib/focus";
import { lockScroll, unlockScroll } from "@/lib/scroll";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/store/useUIStore";
import { NotesPyramid } from "./NotesPyramid";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import { QtyStepper } from "./QtyStepper";
import { SizePicker } from "./SizePicker";

/** A fast look at a fragrance without leaving the shelf: picture, notes, size, add to bag. */
export function QuickView() {
  const id = useUIStore((s) => s.quickViewId);
  const setQuickView = useUIStore((s) => s.setQuickView);
  const open = id !== null;
  // keep the last product mounted while the panel animates out
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (id) setShown(id);
  }, [id]);
  const product = useLiveProduct(shown ?? "") ?? (shown ? PRODUCT_BY_ID[shown] : undefined);
  const add = useAddToBag();
  const panelRef = useRef<HTMLDivElement>(null);
  const [variantId, setVariantId] = useState<string | undefined>();
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setVariantId(product?.variants?.options[0]?.id);
    setQty(1);
  }, [product?.id, product?.variants?.options]);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    const panel = panelRef.current;
    const t = window.setTimeout(() => panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true }), 300);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQuickView(null);
      else if (e.key === "Tab" && panel) trapFocus(e, panel);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      unlockScroll();
    };
  }, [open, setQuickView]);

  const close = () => setQuickView(null);
  const option = product?.variants?.options.find((o) => o.id === variantId);
  const delta = option?.priceDelta ?? 0;
  const soldOut = !product || product.stock <= 0;

  return (
    <div className={cn("fixed inset-0 z-[88] grid place-items-end md:place-items-center", !open && "pointer-events-none")} aria-hidden={!open} inert={!open}>
      <button type="button" tabIndex={-1} aria-label="Close quick view" onClick={close} className={cn("absolute inset-0 bg-fg/35 backdrop-blur-sm transition-opacity duration-500", open ? "opacity-100" : "opacity-0")} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={product ? `Quick view: ${product.name}` : "Quick view"}
        className={cn(
          "relative grid max-h-[92dvh] w-full overflow-y-auto rounded-t-[2rem] bg-surface shadow-lift ring-1 ring-fg/10 md:max-w-5xl md:grid-cols-[1fr_1.05fr] md:rounded-[2rem] transition-[transform,opacity] duration-[700ms] [transition-timing-function:var(--ease-out-expo)]",
          open ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
        )}
        data-lenis-prevent
      >
        <button type="button" onClick={close} aria-label="Close" data-autofocus className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-white shadow-paper transition-transform hover:rotate-90">
          <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
        </button>

        {product && (
          <>
            <div className="relative m-3 aspect-[4/4.2] overflow-hidden rounded-[1.5rem] md:aspect-auto md:min-h-[34rem]" style={{ background: product.wash }}>
              <ProductImage product={product} sizes="(min-width: 768px) 40vw, 90vw" />
            </div>

            <div className="flex flex-col gap-6 p-6 md:p-10">
              <div>
                <p className="eyebrow text-accent-text">{product.isLimited ? "Limited edition" : product.concentration}</p>
                <h2 className="display-lg mt-3">{product.name}</h2>
                <p className="voice mt-2 text-xl text-muted">{product.tagline}</p>
              </div>
              <Price price={(product.salePrice ?? product.price) + delta} compareAt={product.salePrice ? product.price + delta : undefined} size="lg" />
              <NotesPyramid notes={product.notes} compact />
              <SizePicker product={product} value={variantId} onChange={setVariantId} />
              <div className="flex flex-wrap items-center gap-4">
                <QtyStepper value={qty} onChange={setQty} max={Math.min(MAX_QTY, Math.max(1, product.stock))} label="Quantity" />
                <button
                  type="button"
                  disabled={soldOut}
                  onClick={() => {
                    add(product.id, { variantId, quantity: qty });
                    close();
                  }}
                  className="btn btn-flag btn-lg min-w-0 flex-1"
                >
                  {soldOut ? "Sold out" : "Add to bag"}
                </button>
              </div>
              <TLink href={`/product/${product.slug}`} onClick={close} className="inline-flex items-center gap-2 self-start font-display font-bold underline-offset-4 hover:underline">
                Full details <span aria-hidden="true">→</span>
              </TLink>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
