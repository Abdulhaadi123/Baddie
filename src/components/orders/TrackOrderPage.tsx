"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FastForward, Info, MessageCircle, PackageSearch, Search } from "lucide-react";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { Field, Notice, SubmitButton } from "@/components/ui/Form";
import { STORE, whatsappLink } from "@/data/store";
import { useHydrated } from "@/hooks/useHydrated";
import { ORDER_STATUSES, nextStatus, normalizeOrderNumber, orderMatchesContact, ordersForAccount, statusLabel, type Order } from "@/lib/commerce/orders";
import { formatDate, formatPKR } from "@/lib/format";
import { useProfile } from "@/store/useAccountStore";
import { useOrdersStore } from "@/store/useOrdersStore";
import { CancelOrder, OrderDetails, OrderItems, OrderTimeline, OrderTotals, StatusPill } from "./OrderParts";

const CRUMBS = [{ label: "Home", href: "/" }, { label: "Track an order" }];

function Result({ order }: { order: Order }) {
  const advance = useOrdersStore((s) => s.advance);
  const next = nextStatus(order.status);
  const nextLabel = next ? ORDER_STATUSES.find((s) => s.id === next)?.label : null;
  const help = whatsappLink(`Hello BADDIE, I have a question about order ${order.number}.`);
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
          <div className="mt-8">
            <OrderTimeline order={order} />
          </div>
        </section>

        {next && (
          <section className="rounded-[1.75rem] border-2 border-dashed border-fg/20 p-5 sm:p-6" aria-label="Demo control">
            <p className="flex items-center gap-2 font-display text-[0.95rem] font-bold">
              <FastForward className="h-4 w-4" aria-hidden="true" /> Demo control
            </p>
            <p className="mt-1.5 max-w-[60ch] text-[0.9rem] leading-relaxed text-muted">
              In a live store our team and the courier move your order along. To preview the whole journey here, step it forward yourself.
            </p>
            <button type="button" onClick={() => advance(order.id)} className="btn btn-ghost btn-sm mt-4">
              Move to “{nextLabel}”
            </button>
          </section>
        )}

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
          <CancelOrder order={order} />
        </div>
        <div className="card p-6">
          <p className="font-display text-[1.05rem] font-bold">Need a hand?</p>
          <p className="mt-2 text-[0.92rem] leading-relaxed text-muted">
            Quote {order.number} and we will sort it out. We answer {STORE.hours}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {help && (
              <a href={help} target="_blank" rel="noopener noreferrer" className="btn btn-solid btn-sm">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp us
              </a>
            )}
            <TLink href="/contact" className={help ? "btn btn-ghost btn-sm" : "btn btn-solid btn-sm"}>
              Contact us
            </TLink>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function TrackOrderPage() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const profile = useProfile();
  const orders = useOrdersStore((s) => s.orders);

  const qOrder = params.get("order") ?? "";
  const qContact = params.get("contact") ?? "";
  const [number, setNumber] = useState(qOrder);
  const [contact, setContact] = useState(qContact);
  const [errors, setErrors] = useState<{ number?: string; contact?: string }>({});
  const [busy, setBusy] = useState(false);

  const wanted = normalizeOrderNumber(qOrder);
  const found = hydrated && wanted ? orders.find((o) => o.number === wanted) : undefined;
  const mineAsAccount = !!(found && profile && ordersForAccount([found], profile.email).length);
  const allowed = !!found && (mineAsAccount || orderMatchesContact(found, qContact));
  const searched = !!qOrder;
  const mine = hydrated && profile ? ordersForAccount(orders, profile.email).slice(0, 4) : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = normalizeOrderNumber(number);
    const next: typeof errors = {};
    if (!n) next.number = "Enter your order number, like BD-10241.";
    if (!contact.trim() && !profile) next.contact = "Enter the email or phone number you used at checkout.";
    setErrors(next);
    if (next.number || next.contact) return;
    setBusy(true);
    const q = new URLSearchParams({ order: n ?? "" });
    if (contact.trim()) q.set("contact", contact.trim());
    router.push(`/track-order?${q.toString()}`);
    window.setTimeout(() => setBusy(false), 500);
  };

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
        <form onSubmit={submit} noValidate className="card grid items-start gap-5 p-5 sm:p-7 md:grid-cols-[1fr_1fr_auto]" aria-label="Find your order">
          <Field label="Order number" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="BD-10241" autoComplete="off" autoCapitalize="characters" error={errors.number} hint="It is in your confirmation, top right." />
          <Field
            label="Email or phone"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            error={errors.contact}
            optional={!!profile}
            hint={profile ? "Not needed for your own orders." : "The one you used at checkout."}
          />
          <div className="md:pt-[1.7rem]">
            <SubmitButton busy={busy} className="w-full md:w-auto">
              <Search className="h-4 w-4" aria-hidden="true" /> Track
            </SubmitButton>
          </div>
        </form>

        {hydrated && mine.length > 0 && !allowed && (
          <div className="card p-5 sm:p-7">
            <p className="font-display text-[1.05rem] font-bold">Your recent orders</p>
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {mine.map((o) => (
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

        {!hydrated && searched && <div className="h-72 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" aria-busy="true" />}

        {hydrated && searched && !allowed && (
          <Notice tone="error" className="flex gap-3">
            <PackageSearch className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {wanted
                ? "We could not find an order with that number and contact detail in this browser. Check both and try again. Orders from this demo are only kept on the device where they were placed."
                : "That does not look like an order number. It looks like BD-10241."}
            </span>
          </Notice>
        )}

        {hydrated && allowed && found && <Result order={found} />}

        {hydrated && !searched && (
          <Notice tone="info" className="flex gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Demo store: place a test order from the shop and it shows up here. Orders live in this browser only.{" "}
              {!profile && (
                <>
                  Have an account? <TLink href="/login?next=/track-order" className="font-semibold underline underline-offset-4">Log in</TLink> to pick from your orders.
                </>
              )}
            </span>
          </Notice>
        )}
      </div>
    </>
  );
}
