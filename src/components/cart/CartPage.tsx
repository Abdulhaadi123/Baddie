"use client";

import { useState } from "react";
import { Gift, ShoppingBag, Tag, X } from "lucide-react";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { QtyStepper } from "@/components/product/QtyStepper";
import { TLink } from "@/components/shell/Transition";
import { CheckField, Notice, TextAreaField } from "@/components/ui/Form";
import { EmptyState } from "@/components/ui/EmptyState";
import { COUPONS } from "@/data/coupons";
import { useCartPricing } from "@/lib/commerce/live";
import { MAX_QTY } from "@/lib/commerce/pricing";
import { useCartStore } from "@/store/useCartStore";
import { formatPKR } from "@/lib/format";
import { FreeShippingBar, TotalsList } from "./Totals";

/** The full bag: every line with room to breathe, a code box, gift options and a summary that stays in view. */
export function CartPage() {
  const pricing = useCartPricing();
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const couponCode = useCartStore((s) => s.couponCode);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const giftWrap = useCartStore((s) => s.giftWrap);
  const setGiftWrap = useCartStore((s) => s.setGiftWrap);
  const giftNote = useCartStore((s) => s.giftNote);
  const setGiftNote = useCartStore((s) => s.setGiftNote);
  const [code, setCode] = useState("");

  if (!pricing.ready) {
    return (
      <div className="page-container py-10" aria-busy="true">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="h-72 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          <div className="h-72 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
        </div>
      </div>
    );
  }

  if (pricing.lines.length === 0) {
    return (
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<ShoppingBag strokeWidth={1.4} />} title="Your bag is empty" text="Start with the one everyone asks about, or let the quiz find a scent that sounds like you.">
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

  const applied = couponCode && !pricing.couponError;
  const submitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) {
      applyCoupon(code);
      setCode("");
    }
  };

  return (
    <div className="page-container grid items-start gap-8 pb-16 pt-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12 lg:pb-24 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="min-w-0 space-y-4">
        <FreeShippingBar pricing={pricing} />
        <ul className="space-y-4" aria-label="Items in your bag">
          {pricing.lines.map((l) => (
            <li key={l.key} className="grid grid-cols-[5.75rem_minmax(0,1fr)] gap-4 rounded-[1.75rem] bg-surface p-3.5 shadow-paper ring-1 ring-fg/5 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-6 sm:p-4">
              <TLink href={`/product/${l.product.slug}`} className="relative block aspect-[3/4] overflow-hidden rounded-[1.25rem]" style={{ background: l.product.wash }} aria-label={`View ${l.product.name}`}>
                <ProductImage product={l.product} sizes="130px" eager />
              </TLink>
              <div className="flex min-w-0 flex-col py-1 pr-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <TLink href={`/product/${l.product.slug}`} className="display-sm block underline-offset-4 hover:underline">
                      {l.product.name}
                    </TLink>
                    <p className="micro mt-1.5">
                      {l.product.concentration}
                      {l.variantLabel ? ` · ${l.variantLabel}` : ""}
                    </p>
                    <p className="micro mt-0.5 sm:hidden">
                      <Price price={l.unit} compareAt={l.compareAt} size="sm" /> each
                    </p>
                  </div>
                  <Price price={l.total} compareAt={l.compareAt ? l.compareAt * l.quantity : undefined} className="text-[1.05rem] font-bold" />
                </div>
                <p className="micro mt-1 hidden sm:block">
                  <Price price={l.unit} compareAt={l.compareAt} size="sm" /> each
                </p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                  <QtyStepper size="sm" value={l.quantity} max={Math.min(MAX_QTY, Math.max(1, l.available))} label={`${l.product.name} quantity`} onChange={(n) => setQuantity(l.key, n)} />
                  <button type="button" onClick={() => removeLine(l.key)} className="inline-flex items-center gap-1.5 text-[0.85rem] text-muted underline-offset-4 transition-colors hover:text-fg hover:underline">
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                  </button>
                </div>
                {l.quantity >= l.available && l.available <= 5 && <p className="micro mt-2 text-amber">Only {l.available} left in stock</p>}
              </div>
            </li>
          ))}
        </ul>

        <div className="card p-5 sm:p-7">
          <CheckField
            checked={giftWrap}
            onChange={(e) => setGiftWrap(e.target.checked)}
            label={
              <span className="flex items-center gap-2 font-display font-bold">
                <Gift className="h-4 w-4" aria-hidden="true" /> This is a gift
              </span>
            }
            hint="We pack it in the black BADDIE carton with a ribbon, at no charge."
          />
          {giftWrap && (
            <TextAreaField className="mt-5" label="Gift note" optional maxLength={160} rows={3} value={giftNote} onChange={(e) => setGiftNote(e.target.value)} hint={`${giftNote.length}/160. Printed on a card, no prices shown.`} />
          )}
        </div>
      </div>

      <aside aria-label="Order summary" className="card space-y-6 p-6 sm:p-7 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]">
        <h2 className="display-sm">Order summary</h2>

        <div>
          <p className="field-label flex items-center gap-2">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" /> Discount code
          </p>
          {applied ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-ok/10 px-4 py-3 text-[0.92rem]">
              <span>
                <strong className="tnum font-semibold">{couponCode}</strong> applied · {pricing.coupon?.label}
              </span>
              <button type="button" onClick={removeCoupon} className="shrink-0 underline underline-offset-4">
                Remove
              </button>
            </div>
          ) : (
            <form onSubmit={submitCode} className="flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" aria-label="Discount code" autoCapitalize="characters" autoComplete="off" spellCheck={false} className="field field-pill min-w-0 flex-1 uppercase placeholder:normal-case" />
              <button type="submit" className="btn btn-solid shrink-0" disabled={!code.trim()}>
                Apply
              </button>
            </form>
          )}
          {couponCode && pricing.couponError && (
            <Notice tone="error" className="mt-3">
              {pricing.couponError}{" "}
              <button type="button" onClick={removeCoupon} className="font-semibold underline underline-offset-4">
                Remove code
              </button>
            </Notice>
          )}
          <p className="micro mt-3">Sample codes in this demo: {COUPONS.filter((c) => c.active).map((c) => c.code).join(" · ")}</p>
        </div>

        <TotalsList pricing={pricing} deliveryNote={pricing.shipping > 0 ? "Express delivery can be chosen at checkout." : undefined} />

        <div className="grid gap-3">
          <TLink href="/checkout" className="btn btn-flag btn-lg w-full">
            Checkout · {formatPKR(pricing.total)}
          </TLink>
          <TLink href="/shop" className="btn btn-ghost w-full">
            Continue shopping
          </TLink>
        </div>
        <p className="micro text-center">Pay on delivery or by bank transfer. No card details are taken on this site.</p>
      </aside>
    </div>
  );
}
