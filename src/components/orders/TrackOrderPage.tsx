"use client";

import { useActionState, useState } from "react";
import { MessageCircle, PackageSearch, Search } from "lucide-react";
import { trackOrderAction } from "@/app/(store)/track-order/actions";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { Field, Notice, SubmitButton } from "@/components/ui/Form";
import { statusLabel, type Order, type OrderStatus } from "@/lib/commerce/orders";
import type { TrackState } from "@/lib/commerce/track";
import { formatDate, formatPKR } from "@/lib/format";
import { whatsappLink } from "@/lib/store-settings";
import { CancelOrder, OrderDetails, OrderItems, OrderTimeline, OrderTotals, StatusPill } from "./OrderParts";

const CRUMBS = [{ label: "Home", href: "/" }, { label: "Track an order" }];

export interface TrackedOrder {
  order: Order;
  /** the signed link token, when this browser has one (it lets the shopper cancel without an account) */
  token: string | null;
}

function Result({ found }: { found: TrackedOrder }) {
  const { settings } = useCatalog();
  // after a cancel the server hands back the updated order; show that instead of the one the page arrived with
  const [updated, setUpdated] = useState<Order | null>(null);
  const order = updated && updated.id === found.order.id ? updated : found.order;
  const help = whatsappLink(settings, `Hello ${settings.name}, I have a question about order ${order.number}.`);
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
      <div className="min-w-0 space-y-5">
        <section className="card p-6 sm:p-8" aria-labelledby="journey-h">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-muted">Order</p>
              <h2 id="journey-h" className="tnum display-md mt-1">{order.number}</h2>
              <p className="micro mt-2">
                Placed {formatDate(order.createdAt)} · {units} {units === 1 ? "item" : "items"} · {formatPKR(order.total)}
              </p>
            </div>
            <StatusPill status={order.status} />
          </div>
          {order.status !== "cancelled" && order.status !== "delivered" && (
            <p className="mt-5 rounded-2xl bg-fg/[0.05] px-4 py-3 text-[0.92rem]">
              Expected: <strong className="font-semibold">{order.delivery.eta}</strong> · {order.delivery.label}
            </p>
          )}
          {order.tracking && (
            <p className="mt-3 rounded-2xl bg-fg/[0.05] px-4 py-3 text-[0.92rem]">
              With <strong className="font-semibold">{order.tracking.courier}</strong>, tracking number <span className="tnum font-semibold">{order.tracking.number}</span>
              {order.tracking.url && (
                <>
                  {" "}
                  <a href={order.tracking.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">
                    Follow the parcel
                  </a>
                </>
              )}
            </p>
          )}
          <div className="mt-8">
            <OrderTimeline order={order} />
          </div>
        </section>

        <section className="card p-6 sm:p-8" aria-labelledby="what-h">
          <h2 id="what-h" className="font-display text-[1.2rem] font-bold">
            What is in the box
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
          <h2 className="display-sm">Summary</h2>
          <OrderTotals order={order} />
          <CancelOrder order={order} token={found.token} onCancelled={setUpdated} />
        </div>
        <div className="card p-6">
          <p className="font-display text-[1.05rem] font-bold">Need a hand?</p>
          <p className="mt-2 text-[0.92rem] leading-relaxed text-muted">
            Quote {order.number} and we will sort it out. We answer {settings.hours}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {help && (
              <a href={help} target="_blank" rel="noopener noreferrer" className="btn btn-solid btn-sm">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp us
              </a>
            )}
            <TLink href={`/contact?topic=order&order=${encodeURIComponent(order.number)}`} className={help ? "btn btn-ghost btn-sm" : "btn btn-solid btn-sm"}>
              Contact us
            </TLink>
          </div>
        </div>
      </aside>
    </div>
  );
}

/**
 * Looks an order up. Signed-in shoppers arrive from their account with the order already resolved on the server;
 * guests send the order number plus the email or phone from checkout, and the answer comes back without the contact
 * detail ever being put in the address bar.
 */
export function TrackOrderPage({ initial, signedIn, recent, notFound, prefill }: { initial: TrackedOrder | null; signedIn: boolean; recent: { id: string; number: string; status: OrderStatus }[]; notFound: boolean; /** the order number from the address, to save typing */ prefill: string }) {
  const [state, action, pending] = useActionState(trackOrderAction, {} as TrackState);
  const found: TrackedOrder | null = state.order ? { order: state.order, token: state.token ?? null } : state.error ? null : initial;
  const error = state.error ?? (notFound && !initial ? "We could not find that order in your account. Check the number, or enter the email or phone you used at checkout." : "");

  return (
    <>
      <PageIntro
        compact
        crumbs={CRUMBS}
        eyebrow="Where is it?"
        title={<>Track an <em>order</em></>}
        intro="Enter your order number and the email or phone you gave at checkout. You will see exactly where the parcel is."
      />
      <div className="page-container space-y-8 pb-16 pt-8 lg:pb-24">
        <form action={action} noValidate className="card grid items-start gap-5 p-5 sm:p-7 md:grid-cols-[1fr_1fr_auto]" aria-label="Find your order">
          <Field
            label="Order number"
            name="number"
            key={`n${state.values?.number ?? initial?.order.number ?? prefill}`}
            defaultValue={state.values?.number ?? initial?.order.number ?? prefill}
            placeholder="BD-10241"
            autoComplete="off"
            autoCapitalize="characters"
            error={state.fieldErrors?.number}
            hint="It is in your confirmation, top right."
          />
          <Field
            label="Email or phone"
            name="contact"
            key={`c${state.values?.contact ?? ""}`}
            defaultValue={state.values?.contact ?? ""}
            placeholder="you@example.com"
            autoComplete="email"
            error={state.fieldErrors?.contact}
            optional={signedIn}
            hint={signedIn ? "Not needed for your own orders." : "The one you used at checkout."}
          />
          <div className="md:pt-[1.7rem]">
            <SubmitButton busy={pending} className="w-full md:w-auto">
              <Search className="h-4 w-4" aria-hidden="true" /> Track
            </SubmitButton>
          </div>
        </form>

        {recent.length > 0 && !found && (
          <div className="card p-5 sm:p-7">
            <p className="font-display text-[1.05rem] font-bold">Your recent orders</p>
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {recent.map((o) => (
                <li key={o.id}>
                  <TLink href={`/track-order?order=${encodeURIComponent(o.number)}`} className="chip">
                    <span className="tnum font-bold">{o.number}</span>
                    <span className="text-muted">{statusLabel(o.status)}</span>
                  </TLink>
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && !state.fieldErrors && (
          <Notice tone="error" className="flex gap-3">
            <PackageSearch className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </Notice>
        )}

        {found && <Result key={found.order.id} found={found} />}

        {!found && !error && !signedIn && (
          <p className="micro">
            Have an account?{" "}
            <TLink href="/login?next=/track-order" className="font-semibold underline underline-offset-4">
              Log in
            </TLink>{" "}
            to pick from your orders.
          </p>
        )}
      </div>
    </>
  );
}
