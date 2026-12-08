"use client";

import { useState } from "react";
import { Check, Package, PhoneCall, Truck, UserRound } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import type { Order } from "@/lib/commerce/orders";
import { formatDate, formatPKR } from "@/lib/format";
import { CancelOrder, OrderDetails, OrderItems, OrderTotals, StatusPill } from "./OrderParts";

function NextSteps({ order }: { order: Order }) {
  const { settings } = useCatalog();
  const steps = [
    {
      icon: PhoneCall,
      title: "We call to confirm",
      text: `A member of the team confirms your address on ${order.shipping.phone}. ${settings.hours}.`,
    },
    {
      icon: Package,
      title: "We box it",
      text: order.giftWrap ? "Packed in the black BADDIE carton, with a ribbon and your gift note." : "Packed in the black BADDIE carton, with a free sample on the side.",
    },
    {
      icon: Truck,
      title: "It arrives",
      text: `${order.delivery.label}, ${order.delivery.eta}. Keep ${formatPKR(order.total)} in cash ready for the courier.`,
    },
  ];
  return (
    <section className="card p-6 sm:p-8" aria-labelledby="next-h">
      <h2 id="next-h" className="font-display text-[1.2rem] font-bold">
        What happens next
      </h2>
      <ol className="mt-6 grid gap-5 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="relative rounded-2xl bg-fg/[0.04] p-5">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-fg text-bg">
              <s.icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <p className="micro mt-4">Step {i + 1}</p>
            <p className="mt-1 font-display text-[1.02rem] font-bold leading-tight">{s.title}</p>
            <p className="mt-2 text-[0.9rem] leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The page shown right after checkout. The server has already checked that this browser holds the signed link for the
 * order (or is signed in as its owner).
 */
export function ConfirmationPage({ order: initial, token, mine, registerHref, emailed }: { order: Order; token: string | null; mine: boolean; registerHref: string; emailed: boolean }) {
  const [updated, setUpdated] = useState<Order | null>(null);
  const order = updated ?? initial;
  const first = order.customer.name.trim().split(/\s+/)[0] || "there";
  const trackHref = `/track-order?order=${encodeURIComponent(order.number)}${token ? `&t=${encodeURIComponent(token)}` : ""}`;

  return (
    <>
      <PageIntro
        compact
        crumbs={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]}
        eyebrow="Thank you"
        title={
          <>
            Thank you, <em>{first}</em>
          </>
        }
        intro={
          order.status === "cancelled"
            ? `Order ${order.number} was cancelled. Nothing is on its way.`
            : emailed
              ? `Order ${order.number} is placed. We have emailed the details to ${order.customer.email}, and you can follow it any time with your order number.`
              : `Order ${order.number} is placed. Keep this order number: you can follow your order with it any time.`
        }
        aside={
          <div className="flex items-center gap-4 rounded-full bg-surface py-2.5 pl-2.5 pr-6 shadow-paper ring-1 ring-fg/5">
            <span className="relative grid h-12 w-12 place-items-center rounded-full bg-ok text-white">
              <span aria-hidden="true" className="absolute inset-0 rounded-full bg-ok/40 motion-safe:animate-ping [animation-iteration-count:2]" />
              <Check className="relative h-6 w-6" strokeWidth={3} aria-hidden="true" />
            </span>
            <span>
              <span className="micro block">Order number</span>
              <span className="tnum font-display text-[1.25rem] font-extrabold leading-tight">{order.number}</span>
            </span>
          </div>
        }
      />

      <div className="page-container grid items-start gap-8 pb-16 pt-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12 lg:pb-24">
        <div className="min-w-0 space-y-5">
          {order.status !== "cancelled" && <NextSteps order={order} />}
          <section className="card p-6 sm:p-8" aria-labelledby="items-h">
            <h2 id="items-h" className="font-display text-[1.2rem] font-bold">
              Your order
            </h2>
            <div className="mt-6">
              <OrderItems order={order} />
            </div>
            <hr className="my-7 border-line" />
            <OrderDetails order={order} />
          </section>
        </div>

        <aside aria-label="Order summary" className="space-y-5 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]">
          <div className="card space-y-6 p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="display-sm">Summary</h2>
                <p className="micro mt-1.5">Placed {formatDate(order.createdAt)}</p>
              </div>
              <StatusPill status={order.status} />
            </div>
            <OrderTotals order={order} />
            <div className="grid gap-3">
              <TLink href={trackHref} className="btn btn-solid btn-lg w-full">
                Track this order
              </TLink>
              <TLink href="/shop" className="btn btn-ghost btn-lg w-full">
                Continue shopping
              </TLink>
              <CancelOrder order={order} token={token} onCancelled={setUpdated} className="w-full justify-center" />
            </div>
          </div>

          {mine ? (
            <div className="card flex items-start gap-4 p-6">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fg/[0.07]">
                <UserRound className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <p className="text-[0.92rem] leading-relaxed">
                This order is saved to your account. See every order in <TLink href="/account?tab=orders" className="font-semibold underline underline-offset-4">your account</TLink>.
              </p>
            </div>
          ) : (
            <div className="card p-6">
              <p className="font-display text-[1.05rem] font-bold">Keep your orders in one place</p>
              <p className="mt-2 text-[0.92rem] leading-relaxed text-muted">Create an account with the same email and this order, your wishlist and your addresses are waiting for you.</p>
              <TLink href={registerHref} className="btn btn-ghost btn-sm mt-4">
                Create an account
              </TLink>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
