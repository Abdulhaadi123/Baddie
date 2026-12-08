import { Gift, Percent, Truck } from "lucide-react";
import { describeCoupon } from "@/lib/commerce/coupons";
import { formatPKR } from "@/lib/format";
import { sortProducts } from "@/lib/commerce/filters";
import { getCatalogApi, getFeaturedCoupons } from "@/server/web/catalog";
import { Button } from "@/components/ui/Button";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";
import { CopyCode } from "./CopyCode";
import { ProductRail } from "./FeaturedScroller";

const COLUMNS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3" };

/**
 * Special offers: up to two discount codes (the ones marked "featured" in the admin panel that can be used right now),
 * the free-delivery promise from Settings, then everything that is on sale. Nothing here is typed in by hand.
 */
export async function OffersBlock() {
  const [catalog, coupons] = await Promise.all([getCatalogApi(), getFeaturedCoupons()]);
  const onSale = sortProducts(catalog.products.filter((p) => p.salePrice && p.stock > 0), "discount").slice(0, 8);
  const freeOver = catalog.settings.freeShippingThreshold;
  const [first, second] = coupons;

  const cards = [
    first && <CouponCard key={first.code} coupon={first} tone="flag" />,
    freeOver > 0 && (
      <li key="delivery" className="flex flex-col rounded-[1.75rem] bg-surface-2 p-7 shadow-paper sm:rounded-[2rem] sm:p-9">
        <Truck className="h-7 w-7 text-flag" strokeWidth={1.4} aria-hidden="true" />
        <h3 className="display-sm mt-6">Free delivery over {formatPKR(freeOver)}</h3>
        <p className="mt-2 flex-1 text-[0.95rem] text-muted">Standard delivery across Pakistan, applied automatically in your bag.</p>
        <Button href="/shop" variant="solid" className="mt-7 self-start">Start shopping</Button>
      </li>
    ),
    second && <CouponCard key={second.code} coupon={second} tone="bone" />,
  ].filter(Boolean);

  if (cards.length === 0 && onSale.length === 0) return null;
  return (
    <section className="theme-white section-y-sm" aria-labelledby="offers-title">
      <div className="page-container">
        <SectionTitle eyebrow="Special offers" id="offers-title" title="Good scent, better prices" actions={onSale.length > 0 ? <ArrowLink href="/shop?sale=1">See everything on sale</ArrowLink> : undefined} />
        {cards.length > 0 && <ul className={`mt-12 grid gap-4 sm:gap-5 ${COLUMNS[Math.min(3, cards.length)]}`}>{cards}</ul>}
        {onSale.length > 0 && (
          <div className={cards.length > 0 ? "mt-[var(--section-y-sm)]" : "mt-12"}>
            <h3 className="display-sm">On sale now</h3>
            <ProductRail products={onSale} label="Fragrances on sale" className="mt-8" />
          </div>
        )}
      </div>
    </section>
  );
}

function CouponCard({ coupon, tone }: { coupon: Parameters<typeof describeCoupon>[0]; tone: "flag" | "bone" }) {
  const copy = describeCoupon(coupon);
  const Icon = coupon.type === "percent" ? Percent : coupon.type === "fixed" ? Gift : Truck;
  const flag = tone === "flag";
  return (
    <li className={`flex flex-col rounded-[1.75rem] p-7 shadow-paper sm:rounded-[2rem] sm:p-9 ${flag ? "bg-flag text-white" : "bg-[#ece6d9]"}`}>
      <Icon className={`h-7 w-7 ${flag ? "" : "text-flag"}`} strokeWidth={1.4} aria-hidden="true" />
      <h3 className="display-sm mt-6">{copy.title}</h3>
      <p className={`mt-2 flex-1 text-[0.95rem] ${flag ? "text-white/85" : "text-muted"}`}>{copy.text}</p>
      <CopyCode code={coupon.code} className="mt-7 self-start" />
    </li>
  );
}
