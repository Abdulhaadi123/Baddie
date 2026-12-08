"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { cancelOrderAction } from "@/app/(store)/track-order/actions";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { ORDER_STATUSES, isCancellable, paymentLabel, statusLabel, type Order, type OrderStatus } from "@/lib/commerce/orders";
import { cn } from "@/lib/cn";
import { formatDateTime, formatPKR } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/store-settings";
import { useUIStore } from "@/store/useUIStore";

export function StatusPill({ status, className }: { status: OrderStatus; className?: string }) {
  const tone = status === "delivered" ? "bg-ok/15 text-ok" : status === "cancelled" ? "bg-flag/10 text-accent-text" : "bg-fg/[0.07] text-fg";
  return <span className={cn("inline-flex h-7 items-center rounded-full px-3 font-display text-[0.75rem] font-extrabold", tone, className)}>{statusLabel(status)}</span>;
}

/** The delivery journey as a vertical line of steps. Done steps are ticked with the time they happened. */
export function OrderTimeline({ order }: { order: Order }) {
  if (order.status === "cancelled") {
    const when = order.timeline.find((t) => t.status === "cancelled");
    return (
      <div className="flex items-start gap-4 rounded-2xl bg-flag/[0.07] p-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-flag text-white">
          <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
        </span>
        <div>
          <p className="font-display font-bold">This order was cancelled</p>
          {when && <p className="micro mt-1">{formatDateTime(when.at)}</p>}
        </div>
      </div>
    );
  }
  const current = ORDER_STATUSES.findIndex((s) => s.id === order.status);
  return (
    <ol className="relative grid gap-0">
      {ORDER_STATUSES.map((s, i) => {
        const done = i < current || (i === current && order.status === "delivered");
        const active = i === current && !done;
        const isCurrent = i === current; // the last step stays "current" once delivered, so assistive tech announces where the order is
        const at = order.timeline.find((t) => t.status === s.id)?.at;
        return (
          <li key={s.id} className="relative flex gap-4 pb-7 last:pb-0" aria-current={isCurrent ? "step" : undefined}>
            {i < ORDER_STATUSES.length - 1 && <span aria-hidden="true" className={cn("absolute left-[0.95rem] top-9 h-[calc(100%-2.25rem)] w-0.5", i < current ? "bg-fg" : "bg-fg/15")} />}
            <span className={cn("relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-2 transition-colors", done ? "bg-fg text-bg ring-fg" : active ? "bg-flag text-white ring-flag" : "bg-surface text-muted ring-fg/20")}>
              {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : <span className="tnum text-[0.75rem] font-bold">{i + 1}</span>}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn("font-display text-[1rem] font-bold leading-tight", !done && !active && "text-muted")}>{s.label}</p>
              <p className="micro mt-1">{at ? formatDateTime(at) : active || done ? "" : s.description}</p>
              {active && <p className="mt-1.5 text-[0.9rem] leading-snug">{s.description}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderItems({ order }: { order: Order }) {
  const { byId } = useCatalog();
  return (
    <ul className="grid gap-3.5">
      {order.items.map((it) => {
        const p = byId.get(it.productId);
        return (
          <li key={`${it.productId}-${it.variantLabel ?? ""}`} className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-3.5">
            <span className="relative block aspect-[3/4] overflow-hidden rounded-xl" style={{ background: p?.wash ?? "var(--surface-2)" }}>
              {p && <ProductImage product={p} sizes="64px" eager />}
              <span className="tnum absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-bl-lg bg-fg px-1 text-[0.7rem] font-bold text-bg">{it.quantity}</span>
            </span>
            <span className="min-w-0">
              {p ? (
                <TLink href={`/product/${p.slug}`} className="block truncate font-display text-[0.95rem] font-bold underline-offset-4 hover:underline">
                  {it.name}
                </TLink>
              ) : (
                <span className="block truncate font-display text-[0.95rem] font-bold">{it.name}</span>
              )}
              <span className="micro block truncate">{it.variantLabel ?? ""}</span>
            </span>
            <Price price={it.unitPrice * it.quantity} size="sm" />
          </li>
        );
      })}
    </ul>
  );
}

export function OrderTotals({ order }: { order: Order }) {
  const row = (label: string, value: string, tone?: "ok") => (
    <div className="flex items-baseline justify-between gap-4 text-[0.95rem]">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("tnum", tone === "ok" && "text-ok")}>{value}</dd>
    </div>
  );
  return (
    <dl className="grid gap-2.5">
      {row("Subtotal", formatPKR(order.subtotal))}
      {order.discount > 0 && row(`Code ${order.couponCode ?? ""}`.trim(), `−${formatPKR(order.discount)}`, "ok")}
      {row(order.delivery.label, order.shippingFee === 0 ? "Free" : formatPKR(order.shippingFee))}
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3.5">
        <dt className="font-display text-[1.05rem] font-bold">Total</dt>
        <dd className="tnum text-[1.4rem] font-bold">{formatPKR(order.total)}</dd>
      </div>
    </dl>
  );
}

function AddressBlock({ title, a }: { title: string; a: Order["shipping"] }) {
  return (
    <div>
      <p className="eyebrow text-muted">{title}</p>
      <address className="mt-2 text-[0.95rem] not-italic leading-relaxed">
        {a.fullName}
        <br />
        {a.line1}
        {a.line2 ? <>, {a.line2}</> : null}
        <br />
        {a.city}, {a.province}
        {a.postalCode ? ` ${a.postalCode}` : ""}
        <br />
        <span className="tnum">{a.phone}</span>
      </address>
    </div>
  );
}

/** Where it goes, how it is paid and how it travels. */
export function OrderDetails({ order }: { order: Order }) {
  const { settings } = useCatalog();
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <AddressBlock title="Delivery address" a={order.shipping} />
      {order.billingSameAsShipping ? (
        <div>
          <p className="eyebrow text-muted">Billing address</p>
          <p className="mt-2 text-[0.95rem]">Same as delivery</p>
        </div>
      ) : (
        <AddressBlock title="Billing address" a={order.billing} />
      )}
      <div>
        <p className="eyebrow text-muted">Payment</p>
        <p className="mt-2 text-[0.95rem]">
          {paymentMethodLabel(settings, order.paymentMethod)}
          <br />
          <span className="text-muted">{paymentLabel(order.paymentStatus)}</span>
        </p>
      </div>
      <div>
        <p className="eyebrow text-muted">Delivery</p>
        <p className="mt-2 text-[0.95rem]">
          {order.delivery.label}
          <br />
          <span className="text-muted">{order.delivery.eta}</span>
        </p>
      </div>
      {(order.giftWrap || order.giftNote) && (
        <div className="sm:col-span-2">
          <p className="eyebrow text-muted">Gift</p>
          <p className="mt-2 text-[0.95rem]">{order.giftNote ? <>Wrapped, with the note: <span className="voice text-[1.1rem]">“{order.giftNote}”</span></> : "Gift wrapped"}</p>
        </div>
      )}
      {order.notes && (
        <div className="sm:col-span-2">
          <p className="eyebrow text-muted">Your notes</p>
          <p className="mt-2 text-[0.95rem]">{order.notes}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Cancel with a short "are you sure". Only shown while the order is still in the cancellable window. The server decides:
 * `token` is the signed link this browser was given for the order (confirmation page, tracking result); without one the
 * signed-in session is used. `onCancelled` receives the updated order so the screen can show it straight away.
 */
export function CancelOrder({ order, token = null, onCancelled, className }: { order: Order; token?: string | null; onCancelled?: (order: Order) => void; className?: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const pushToast = useUIStore((s) => s.pushToast);
  if (!isCancellable(order)) return null;
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={cn("btn btn-ghost btn-sm", className)}>
        Cancel order
      </button>
    );
  }
  const confirm = () =>
    start(async () => {
      setError("");
      const result = await cancelOrderAction(order.number, token).catch(() => null);
      if (result?.ok) {
        pushToast(`Order ${order.number} cancelled`, { tone: "info" });
        setAsking(false);
        onCancelled?.(result.order);
      } else {
        setError(result?.error ?? "We could not reach the server. Please try again.");
      }
    });
  return (
    <div role="alertdialog" aria-label={`Cancel order ${order.number}`} className={cn("rounded-2xl bg-flag/[0.07] p-4 text-[0.92rem]", className)}>
      <p className="font-display font-bold">Cancel order {order.number}?</p>
      <p className="mt-1 text-muted">Nothing has been boxed yet, so it is free to cancel. The fragrances go back on the shelf.</p>
      {error && (
        <p role="alert" className="mt-2 font-semibold text-accent-text">
          {error}
        </p>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <button type="button" className="btn btn-flag btn-sm" onClick={confirm} disabled={pending}>
          {pending ? "Cancelling…" : "Yes, cancel it"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)} disabled={pending}>
          Keep my order
        </button>
      </div>
    </div>
  );
}
