"use client";

import { useCatalog } from "@/components/catalog/CatalogProvider";
import { Pennant } from "@/components/ui/Pennant";
import type { CartPricing } from "@/lib/commerce/live";
import { formatPKR } from "@/lib/format";

/** "Add Rs 1,200 for free delivery" with a bar: shared by the bag page and the drawer's logic. */
export function FreeShippingBar({ pricing }: { pricing: Pick<CartPricing, "freeShippingRemaining" | "subtotal"> }) {
  const { settings } = useCatalog();
  // free delivery switched off in Settings: nothing to count towards
  if (settings.freeShippingThreshold <= 0) return null;
  const progress = Math.min(1, pricing.subtotal / settings.freeShippingThreshold);
  return (
    <div className="rounded-[1.4rem] bg-surface px-5 py-4 shadow-paper ring-1 ring-fg/5">
      <p className="micro flex items-center gap-2 text-fg">
        <Pennant className="h-3 w-auto text-flag" />
        {pricing.freeShippingRemaining > 0 ? (
          <span>
            Add <strong className="tnum font-semibold">{formatPKR(pricing.freeShippingRemaining)}</strong> more for free delivery
          </span>
        ) : (
          <span>Free standard delivery unlocked</span>
        )}
      </p>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Progress to free delivery">
        <div className="h-full origin-left rounded-full bg-flag transition-transform duration-700 [transition-timing-function:var(--ease-out-expo)]" style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}

function Row({ label, children, strong, tone }: { label: string; children: React.ReactNode; strong?: boolean; tone?: "ok" }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "border-t border-line pt-4" : ""}`}>
      <dt className={strong ? "font-display text-[1.05rem] font-bold" : "text-[0.95rem] text-muted"}>{label}</dt>
      <dd className={`tnum ${strong ? "text-[1.45rem] font-bold" : "text-[0.95rem]"} ${tone === "ok" ? "text-ok" : ""}`}>{children}</dd>
    </div>
  );
}

/** The money lines of an order: subtotal, savings, code, delivery, total. */
export function TotalsList({ pricing, deliveryNote }: { pricing: CartPricing; deliveryNote?: string }) {
  return (
    <dl className="grid gap-3">
      <Row label={`Subtotal (${pricing.itemCount} ${pricing.itemCount === 1 ? "item" : "items"})`}>{formatPKR(pricing.subtotal)}</Row>
      {pricing.saleSavings > 0 && (
        <Row label="Sale prices already applied" tone="ok">
          −{formatPKR(pricing.saleSavings)}
        </Row>
      )}
      {pricing.couponDiscount > 0 && pricing.coupon && (
        <Row label={`Code ${pricing.coupon.code}`} tone="ok">
          −{formatPKR(pricing.couponDiscount)}
        </Row>
      )}
      <Row label={pricing.shippingLabel}>{pricing.shipping === 0 ? "Free" : formatPKR(pricing.shipping)}</Row>
      {deliveryNote && <p className="micro -mt-1">{deliveryNote}</p>}
      <Row label="Total" strong>
        {formatPKR(pricing.total)}
      </Row>
    </dl>
  );
}
