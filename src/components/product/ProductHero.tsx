"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Banknote, Gift, MessageCircle, Package, RotateCcw, Truck } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { TLink } from "@/components/shell/Transition";
import { Accordion } from "@/components/ui/Accordion";
import { Notice } from "@/components/ui/Form";
import { FAMILIES, INTENSITY_LABEL, MOODS, discountPercent, unitPrice, type ProductDetail } from "@/data/catalog";
import { cn } from "@/lib/cn";
import { MAX_QTY } from "@/lib/commerce/pricing";
import { useLiveProduct } from "@/lib/commerce/live";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { formatPKR } from "@/lib/format";
import { deliveryOptions, whatsappLink } from "@/lib/store-settings";
import { useRecentStore } from "@/store/useShopperStore";
import { Price } from "./Price";
import { ProductGallery } from "./ProductGallery";
import { ProductImage } from "./ProductImage";
import { QtyStepper } from "./QtyStepper";
import { SizePicker } from "./SizePicker";
import { WishlistButton } from "./WishlistButton";

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[1.25rem] bg-surface px-4 py-3.5 shadow-paper ring-1 ring-fg/5">
      <dt className="eyebrow text-muted">{label}</dt>
      <dd className="mt-1.5 font-display text-[1rem] font-bold leading-tight">{children}</dd>
    </div>
  );
}

function Dots({ n, of = 5 }: { n: number; of?: number }) {
  return (
    <span className="mt-1 flex gap-1" role="img" aria-label={`${n} out of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < n ? "bg-flag" : "bg-fg/15")} />
      ))}
    </span>
  );
}

/**
 * Everything above the fold of a product page: the picture frame on the left (3D model, studio shot, photographs) and the
 * buying column on the right. One client component because the chosen size drives both (it scales the 3D model).
 */
export function ProductHero({ detail }: { detail: ProductDetail }) {
  const router = useRouter();
  const add = useAddToBag();
  const live = useLiveProduct(detail.id) ?? detail;
  const [variantId, setVariantId] = useState<string | undefined>(detail.variants?.options[0]?.id);
  const [qty, setQty] = useState(1);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  // remember it for "Recently viewed"
  useEffect(() => useRecentStore.getState().push(detail.id), [detail.id]);

  // the sticky bar on phones shows once the real buttons have scrolled away
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCtaVisible(e.isIntersecting || e.boundingClientRect.top > 0), { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const options = detail.variants?.options ?? [];
  const option = options.find((o) => o.id === variantId);
  const delta = option?.priceDelta ?? 0;
  const unit = unitPrice(live, delta);
  const compareAt = live.salePrice ? live.price + delta : undefined;
  const off = discountPercent(live);
  const left = option?.stock !== undefined ? Math.min(option.stock, live.stock) : live.stock;
  const soldOut = left <= 0;
  const max = Math.max(1, Math.min(MAX_QTY, left));
  const mls = options.map((o) => o.ml);
  const sizeT = option && mls.length > 1 ? (option.ml - Math.min(...mls)) / (Math.max(...mls) - Math.min(...mls)) : 1;
  const family = FAMILIES.find((f) => f.id === detail.families[0]);
  const moods = MOODS.filter((m) => detail.moods.includes(m.id));
  const isSet = detail.kind !== "fragrance";
  const { settings } = useCatalog();
  const wa = whatsappLink(settings, `Hello ${settings.name}, I have a question about ${detail.name}.`);
  const deliveries = deliveryOptions(settings);
  const standard = deliveries.find((d) => d.id === "standard") ?? deliveries[0];
  const express = deliveries.find((d) => d.id === "express");

  const onAdd = () => add(detail.id, { variantId, quantity: qty });
  const onBuy = () => {
    const res = add(detail.id, { variantId, quantity: qty, openDrawer: false });
    if (res.ok) router.push("/checkout");
  };

  return (
    <div className="page-container grid grid-cols-[minmax(0,1fr)] gap-10 pb-16 pt-2 sm:pb-20 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-14 xl:gap-20">
      <ProductGallery product={live} photos={detail.gallery} sizeT={sizeT} soldOut={soldOut} />

      <div className="min-w-0 lg:pt-3">
        <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
          <span className="h-px w-8 bg-flag" aria-hidden="true" />
          {isSet ? (detail.kind === "gift-set" ? "Gift set" : "Discovery set") : `${family?.name ?? "Fragrance"} · ${detail.concentration}`}
        </p>
        <h1 className="display-lg mt-5">{detail.name}</h1>
        {detail.tagline && <p className="voice mt-3 text-[1.5rem] leading-snug text-muted">{detail.tagline}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Price price={unit} compareAt={compareAt} size="lg" className="font-bold" />
          {off > 0 && <span className="rounded-full bg-flag/10 px-3 py-1.5 font-display text-[0.75rem] font-extrabold text-accent-text">Save {off}%</span>}
          <span className="micro">{option ? `${option.label} · ${option.format ?? detail.format}` : detail.format}</span>
        </div>
        {isSet && detail.bundleValue && detail.bundleValue > unit && (
          <p className="micro mt-2">Worth {formatPKR(detail.bundleValue)} bought separately. You save {formatPKR(detail.bundleValue - unit)}.</p>
        )}

        {detail.description && <p className="lead mt-6 max-w-[52ch]">{detail.description}</p>}

        <dl className="mt-7 grid gap-3" style={{ gridTemplateColumns: `repeat(${isSet ? 3 : 1 + (detail.longevity ? 1 : 0) + (detail.sillage ? 1 : 0)}, minmax(0, 1fr))` }}>
          {isSet ? (
            <>
              <Stat label="Inside">{detail.contains?.reduce((n, c) => n + c.qty, 0) ?? 0} fragrances</Stat>
              <Stat label="Packaging">Black carton</Stat>
              <Stat label="For">{detail.gender === "women" ? "Women" : detail.gender === "men" ? "Men" : "Everyone"}</Stat>
            </>
          ) : (
            <>
              {detail.longevity && <Stat label="Lasts">{detail.longevity}</Stat>}
              {detail.sillage && <Stat label="Sillage">{detail.sillage}</Stat>}
              <Stat label="Intensity">
                {INTENSITY_LABEL[detail.intensity]}
                <Dots n={detail.intensity} />
              </Stat>
            </>
          )}
        </dl>

        {(family || moods.length > 0) && !isSet && (
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Scent family and mood">
            {detail.families.map((id) => {
              const f = FAMILIES.find((x) => x.id === id);
              return f ? (
                <li key={id}>
                  <TLink href={`/shop?family=${id}`} className="chip !h-9 !text-[0.8rem]">
                    {f.name}
                  </TLink>
                </li>
              ) : null;
            })}
            {moods.map((m) => (
              <li key={m.id}>
                <TLink href={`/shop?mood=${m.id}`} className="chip !h-9 !border-transparent !bg-fg/[0.06] !text-[0.8rem]">
                  {m.label}
                </TLink>
              </li>
            ))}
          </ul>
        )}

        {detail.variants && <SizePicker product={live} value={variantId} onChange={setVariantId} className="mt-8" />}

        <div ref={ctaRef} className="mt-8 space-y-3">
          {soldOut ? (
            <Notice tone="warning">
              {detail.name} is sold out for now.{" "}
              <TLink href="/shop" className="font-semibold underline underline-offset-4">
                Browse what is in stock
              </TLink>
              .
            </Notice>
          ) : (
            <>
              <div className="flex items-stretch gap-3">
                <QtyStepper value={qty} onChange={setQty} max={max} />
                <button type="button" onClick={onAdd} className="btn btn-flag btn-lg min-w-0 flex-1">
                  <span className="truncate">Add to bag · {formatPKR(unit * qty)}</span>
                </button>
                <WishlistButton productId={detail.id} name={detail.name} className="!h-12 !w-12 shrink-0 !bg-surface ring-1 ring-fg/15 !shadow-none" />
              </div>
              <button type="button" onClick={onBuy} className="btn btn-solid btn-lg w-full">
                Buy now
              </button>
              {left <= 5 && <p className="micro text-accent-text">Only {left} left</p>}
            </>
          )}
          {soldOut && <WishlistButton productId={detail.id} name={detail.name} variant="label" className="w-full" />}
        </div>

        <ul className="mt-8 grid gap-x-6 gap-y-4 rounded-[1.5rem] bg-paper-deep/70 p-5 ring-1 ring-fg/5 sm:grid-cols-2">
          <li className="flex gap-3.5">
            <Truck className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-[0.92rem] font-semibold leading-tight">{settings.freeShippingThreshold > 0 ? `Free delivery over ${formatPKR(settings.freeShippingThreshold)}` : "Delivery across Pakistan"}</p>
              <p className="micro mt-1">{standard?.eta}{express ? `, or ${express.eta} express in major cities` : ""}</p>
            </div>
          </li>
          <li className="flex gap-3.5">
            <Banknote className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-[0.92rem] font-semibold leading-tight">Cash on delivery</p>
              <p className="micro mt-1">Pay the courier when your parcel arrives</p>
            </div>
          </li>
          <li className="flex gap-3.5">
            <RotateCcw className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-[0.92rem] font-semibold leading-tight">{settings.returnWindowDays}-day returns</p>
              <p className="micro mt-1">On unopened, unused items</p>
            </div>
          </li>
          <li className="flex gap-3.5">
            <Gift className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <div>
              <p className="text-[0.92rem] font-semibold leading-tight">Gift wrap and a note</p>
              <p className="micro mt-1">Add both in your bag</p>
            </div>
          </li>
        </ul>

        <TLink href={`/unbox?p=${detail.slug}`} className="card group mt-4 flex items-center gap-4 p-4 sm:p-5" data-cursor="Open">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-fg text-bg">
            <Package className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[1rem] font-bold leading-tight">Watch it come out of the box</span>
            <span className="micro mt-1 block">Open the carton in 3D and meet {detail.name} up close.</span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
        </TLink>

        <div className="mt-8 border-t border-line">
          <Accordion title="Details" defaultOpen>
            <dl className="grid gap-y-3 text-[0.95rem]">
              {detail.specs.map((s) => (
                <div key={s.label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4">
                  <dt className="text-muted">{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          </Accordion>
          <Accordion title="What you get">
            <ul className="grid gap-2.5 text-[0.95rem]">
              {detail.highlights.map((h) => (
                <li key={h} className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-flag" />
                  {h}
                </li>
              ))}
            </ul>
          </Accordion>
          <Accordion title={detail.howToWear.length ? "How to wear it" : "Care"}>
            {detail.howToWear.length > 0 && (
              <ul className="grid gap-2.5 text-[0.95rem]">
                {detail.howToWear.map((h) => (
                  <li key={h} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-flag" />
                    {h}
                  </li>
                ))}
              </ul>
            )}
            <p className={detail.howToWear.length ? "micro mt-4" : "text-[0.95rem]"}>{detail.care}</p>
          </Accordion>
          <Accordion title="Delivery and returns">
            <div className="grid gap-3 text-[0.95rem] leading-relaxed">
              <p>
                {standard ? `Standard delivery takes ${standard.eta.toLowerCase()} and costs ${formatPKR(standard.fee)}` : "Delivery is arranged at checkout"}
                {standard && settings.freeShippingThreshold > 0 ? `, or nothing on orders of ${formatPKR(settings.freeShippingThreshold)} or more.` : "."}
                {express ? ` Express (${express.eta.toLowerCase()}, ${formatPKR(express.fee)}) is available in ${express.note?.toLowerCase() ?? "major cities"}.` : ""}
              </p>
              <p>
                Changed your mind? Unopened, unused items can be returned within {settings.returnWindowDays} days of delivery.{" "}
                <TLink href="/returns" className="font-semibold underline underline-offset-4">
                  Read the returns policy
                </TLink>
                .
              </p>
            </div>
          </Accordion>
        </div>

        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2.5 font-display text-[0.92rem] font-bold underline-offset-4 hover:underline">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Ask us about {detail.name} on WhatsApp
          </a>
        )}
      </div>

      {/* phones: the buy button follows you down the page */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/92 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl transition-transform duration-500 [transition-timing-function:var(--ease-out-expo)] lg:hidden",
          ctaVisible || soldOut ? "translate-y-full" : "translate-y-0"
        )}
        inert={ctaVisible || soldOut}
      >
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <span className="relative h-12 w-10 shrink-0 overflow-hidden rounded-xl" style={{ background: detail.wash }}>
            <ProductImage product={detail} sizes="48px" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[0.92rem] font-bold leading-tight">{detail.name}</p>
            <Price price={unit * qty} compareAt={compareAt ? compareAt * qty : undefined} size="sm" />
          </div>
          <button type="button" onClick={onAdd} className="btn btn-flag">
            Add to bag
          </button>
        </div>
      </div>
    </div>
  );
}
