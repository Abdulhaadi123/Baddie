import { Gift, Percent, Truck } from "lucide-react";
import { PRODUCTS } from "@/data/catalog";
import { STORE } from "@/data/store";
import { formatPKR } from "@/lib/format";
import { sortProducts } from "@/lib/commerce/filters";
import { Button } from "@/components/ui/Button";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";
import { CopyCode } from "./CopyCode";
import { ProductRail } from "./FeaturedScroller";

/** Special offers: three promotions you can act on, then everything that is on sale. Codes are the sample coupons in data/coupons.ts. */
export function OffersBlock() {
  const onSale = sortProducts(PRODUCTS.filter((p) => p.salePrice && p.stock > 0), "discount").slice(0, 8);
  return (
    <section className="theme-white section-y-sm" aria-labelledby="offers-title">
      <div className="page-container">
        <SectionTitle eyebrow="Special offers" id="offers-title" title="Good scent, better prices" actions={<ArrowLink href="/shop?sale=1">See everything on sale</ArrowLink>} />
        <ul className="mt-12 grid gap-4 sm:gap-5 lg:grid-cols-3">
          <li className="flex flex-col rounded-[1.75rem] bg-flag p-7 text-white shadow-paper sm:rounded-[2rem] sm:p-9">
            <Percent className="h-7 w-7" strokeWidth={1.4} aria-hidden="true" />
            <h3 className="display-sm mt-6">10% off your order</h3>
            <p className="mt-2 flex-1 text-[0.95rem] text-white/85">On orders over {formatPKR(3000)}, up to {formatPKR(2000)} off.</p>
            <CopyCode code="BADDIE10" className="mt-7 self-start" />
          </li>
          <li className="flex flex-col rounded-[1.75rem] bg-surface-2 p-7 shadow-paper sm:rounded-[2rem] sm:p-9">
            <Truck className="h-7 w-7 text-flag" strokeWidth={1.4} aria-hidden="true" />
            <h3 className="display-sm mt-6">Free delivery over {formatPKR(STORE.freeShippingThreshold)}</h3>
            <p className="mt-2 flex-1 text-[0.95rem] text-muted">Standard delivery across Pakistan, applied automatically in your bag.</p>
            <Button href="/shop" variant="solid" className="mt-7 self-start">Start shopping</Button>
          </li>
          <li className="flex flex-col rounded-[1.75rem] bg-[#ece6d9] p-7 shadow-paper sm:rounded-[2rem] sm:p-9">
            <Gift className="h-7 w-7 text-flag" strokeWidth={1.4} aria-hidden="true" />
            <h3 className="display-sm mt-6">{formatPKR(500)} off big baskets</h3>
            <p className="mt-2 flex-1 text-[0.95rem] text-muted">On orders over {formatPKR(6000)}. A good excuse for a gift set.</p>
            <CopyCode code="FLAGGED500" className="mt-7 self-start" />
          </li>
        </ul>
        {onSale.length > 0 && (
          <div className="mt-[var(--section-y-sm)]">
            <h3 className="display-sm">On sale now</h3>
            <ProductRail products={onSale} label="Fragrances on sale" className="mt-8" />
          </div>
        )}
      </div>
    </section>
  );
}
