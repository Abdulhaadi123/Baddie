"use client";

import { useState } from "react";
import { ChevronDown, Package, Repeat } from "lucide-react";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { CancelOrder, OrderDetails, OrderItems, OrderTimeline, OrderTotals, StatusPill } from "@/components/orders/OrderParts";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { PRODUCT_BY_ID } from "@/data/catalog";
import { cn } from "@/lib/cn";
import type { Order } from "@/lib/commerce/orders";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { formatDate, plural } from "@/lib/format";
import { useCartStore } from "@/store/useCartStore";
import { useUIStore } from "@/store/useUIStore";

/** A row of overlapping vial thumbnails: what was in the order at a glance. */
export function OrderThumbs({ order, max = 4 }: { order: Order; max?: number }) {
  const shown = order.items.slice(0, max);
  const more = order.items.length - shown.length;
  return (
    <div className="flex items-center">
      {shown.map((it, i) => {
        const p = PRODUCT_BY_ID[it.productId];
        return (
          <span key={`${it.productId}-${i}`} className="relative -ml-3 block aspect-[3/4] w-12 overflow-hidden rounded-xl ring-[3px] ring-surface first:ml-0" style={{ background: p?.wash ?? "var(--surface-2)", zIndex: max - i }}>
            {p && <ProductImage product={p} sizes="64px" eager={i === 0} />}
          </span>
        );
      })}
      {more > 0 && <span className="tnum -ml-3 grid h-14 w-12 place-items-center rounded-xl bg-fg/[0.07] text-[0.82rem] font-bold ring-[3px] ring-surface">+{more}</span>}
    </div>
  );
}

function OrderCard({ order, defaultOpen = false }: { order: Order; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const addToBag = useAddToBag();
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const pushToast = useUIStore((s) => s.pushToast);
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  const reorder = () => {
    let added = 0;
    for (const it of order.items) {
      const product = PRODUCT_BY_ID[it.productId];
      if (!product) continue;
      const variantId = product.variants?.options.find((o) => o.label === it.variantLabel)?.id;
      if (addToBag(it.productId, { variantId, quantity: it.quantity, openDrawer: false }).ok) added += 1;
    }
    if (added) {
      setDrawerOpen(true);
      pushToast(`${plural(added, "fragrance")} from ${order.number} added to your bag`);
    }
  };

  return (
    <li className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="tnum font-display text-[1.15rem] font-extrabold">{order.number}</p>
          <p className="micro mt-1">
            Placed {formatDate(order.createdAt)} · {plural(units, "item")}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <StatusPill status={order.status} />
          <Price price={order.total} className="text-[1.05rem] font-bold" />
        </div>
      </div>
      <div className="mt-5">
        <OrderThumbs order={order} />
      </div>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={`o-${order.id}`} className="btn btn-ghost btn-sm">
          {open ? "Hide details" : "View details"} <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
        <TLink href={`/track-order?order=${encodeURIComponent(order.number)}`} className="btn btn-ghost btn-sm">
          Track
        </TLink>
        <button type="button" onClick={reorder} className="btn btn-ghost btn-sm">
          <Repeat className="h-4 w-4" aria-hidden="true" /> Buy again
        </button>
      </div>
      {open && (
        <div id={`o-${order.id}`} className="mt-7 grid gap-8 border-t border-line pt-7 xl:grid-cols-2">
          <div className="space-y-7">
            <OrderTimeline order={order} />
            <CancelOrder order={order} />
          </div>
          <div className="space-y-7">
            <OrderItems order={order} />
            <OrderTotals order={order} />
            <hr className="border-line" />
            <OrderDetails order={order} />
          </div>
        </div>
      )}
    </li>
  );
}

export function OrdersTab({ orders }: { orders: Order[] }) {
  if (orders.length === 0) {
    return (
      <EmptyState icon={<Package strokeWidth={1.4} />} title="No orders yet" text="When you place an order it shows up here, with a live status and everything you need to track it.">
        <TLink href="/shop" className="btn btn-solid btn-lg">
          Shop all fragrances
        </TLink>
      </EmptyState>
    );
  }
  return (
    <ul className="space-y-4" aria-label="Your orders">
      {orders.map((o, i) => (
        <OrderCard key={o.id} order={o} defaultOpen={orders.length === 1 && i === 0} />
      ))}
    </ul>
  );
}
