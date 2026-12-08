"use client";

import { useState } from "react";
import { Banknote, Check, Copy, MessageCircle, Package, PhoneCall, Truck, UserRound } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import type { Order } from "@/lib/commerce/orders";
import { cn } from "@/lib/cn";
import { formatDate, formatPKR } from "@/lib/format";
import { whatsappLink, type BankDetails } from "@/lib/store-settings";
import { CancelOrder, OrderDetails, OrderItems, OrderTotals, StatusPill } from "./OrderParts";

function CopyRow({ label, value, shown }: { label: string; value: string; shown?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-fg/[0.04] px-4 py-3">
      <div className="min-w-0">
        <dt className="micro">{label}</dt>
        <dd className="tnum mt-0.5 break-words font-display text-[0.98rem] font-bold">{shown ?? value}</dd>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value).catch(() => undefined);
          setDone(true);
          window.setTimeout(() => setDone(false), 1600);
        }}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface shadow-paper ring-1 ring-fg/10 transition-colors hover:bg-fg hover:text-bg"
        aria-label={`Copy ${label.toLowerCase()}`}
      >
        {done ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        <span className="sr-only" aria-live="polite">{done ? "Copied" : ""}</span>
      </button>
    </div>
  );
}

function BankCard({ order, bank }: { order: Order; bank: BankDetails }) {
  const { settings } = useCatalog();
  const wa = whatsappLink(settings, `Hello ${settings.name}, I have paid for order ${order.number} (${formatPKR(order.total)}). Receipt attached.`);
  const mail = `mailto:${settings.email}?subject=${encodeURIComponent(`Payment receipt for ${order.number}`)}`;
  return (
    <section className="card p-6 ring-2 !ring-flag/25 sm:p-8" aria-labelledby="bank-h">
      <h2 id="bank-h" className="flex items-center gap-3 font-display text-[1.2rem] font-bold">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-flag text-white">
          <Banknote className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        Pay by bank transfer
      </h2>
      <p className="mt-3 max-w-[56ch] text-[0.95rem] leading-relaxed text-muted">
        Send <strong className="tnum text-fg">{formatPKR(order.total)}</strong> to the account below and write <strong className="text-fg">{order.number}</strong> in the transfer note. Your order is confirmed
        once the money reaches us.
      </p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        <CopyRow label="Bank" value={bank.bankName} />
        <CopyRow label="Account title" value={bank.accountTitle} />
        <CopyRow label="Account number" value={bank.accountNumber} />
        <CopyRow label="IBAN" value={bank.iban} />
        <CopyRow label="Amount" value={String(Math.round(order.total))} shown={formatPKR(order.total)} />
        <CopyRow label="Reference" value={order.number} />
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-solid btn-sm">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Send the receipt on WhatsApp
          </a>
        )}
        <a href={mail} className={cn("btn btn-sm", wa ? "btn-ghost" : "btn-solid")}>
          Email the receipt
        </a>
      </div>
    </section>
  );
}

function NextSteps({ order }: { order: Order }) {
  const { settings } = useCatalog();
  const bank = order.paymentMethod === "bank-transfer";
  const steps = [
    {
      icon: bank ? Banknote : PhoneCall,
      title: bank ? "We wait for your transfer" : "We call to confirm",
      text: bank ? "As soon as the money lands, we confirm the order and start packing." : `A member of the team confirms your address on ${order.shipping.phone}. ${settings.hours}.`,
    },
    {
      icon: Package,
      title: "We box it",
      text: order.giftWrap ? "Packed in the black BADDIE carton, with a ribbon and your gift note." : "Packed in the black BADDIE carton, with a free sample on the side.",
    },
    {
      icon: Truck,
      title: "It arrives",
      text: `${order.delivery.label}, ${order.delivery.eta}.${bank ? "" : ` Keep ${formatPKR(order.total)} ready for the courier.`}`,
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
 * order (or is signed in as its owner), and only hands over the bank details when the order is paid by transfer.
 */
export function ConfirmationPage({ order: initial, token, bank, mine, registerHref }: { order: Order; token: string | null; bank: BankDetails | null; mine: boolean; registerHref: string }) {
  const [updated, setUpdated] = useState<Order | null>(null);
  const order = updated ?? initial;
  const first = order.customer.name.trim().split(/\s+/)[0] || "there";
  const bankDue = !!bank && order.paymentMethod === "bank-transfer" && order.paymentStatus === "awaiting-transfer" && order.status !== "cancelled";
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
            : `Order ${order.number} is placed. We have emailed the details to ${order.customer.email}, and you can follow it any time with your order number.`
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
          {bankDue && bank && <BankCard order={order} bank={bank} />}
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
