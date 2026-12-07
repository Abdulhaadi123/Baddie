import type { Metadata } from "next";
import { Clock, MapPin, PackageCheck, Truck } from "lucide-react";
import { LegalLayout, type LegalSection } from "@/components/pages/LegalLayout";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { DELIVERY_OPTIONS, EXPRESS_CITIES, STORE } from "@/data/store";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Shipping and delivery",
  description: "BADDIE delivery options, fees, timing and how tracking works.",
  alternates: { canonical: "/shipping" },
};

const UPDATED = "7 December 2026";

const sections: LegalSection[] = [
  {
    id: "options",
    title: "Delivery options",
    body: (
      <>
        <p>Two ways to get your order. The fee for your address and basket is always shown in your bag and at checkout before you pay.</p>
        <div className="not-prose mt-6 grid gap-4 sm:grid-cols-2">
          {DELIVERY_OPTIONS.map((d) => (
            <div key={d.id} className="rounded-2xl bg-fg/[0.04] p-5">
              <p className="flex items-center gap-2.5 font-display text-[1.05rem] font-bold">
                {d.id === "express" ? <Truck className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" /> : <PackageCheck className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />}
                {d.label}
              </p>
              <p className="tnum mt-3 text-[1.6rem] font-extrabold leading-none">{formatPKR(d.fee)}</p>
              <p className="mt-2 text-[0.9rem] text-muted">{d.eta}</p>
              {d.freeOver && <p className="mt-3 text-[0.9rem] font-semibold text-ok">Free over {formatPKR(d.freeOver)}</p>}
              {d.note && <p className="mt-1 text-[0.9rem] text-muted">{d.note}</p>}
            </div>
          ))}
        </div>
      </>
    ),
  },
  {
    id: "express",
    title: "Where express delivery goes",
    body: (
      <>
        <p>Express delivery is offered in these cities for now:</p>
        <ul>
          {EXPRESS_CITIES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <p>Anywhere else, choose standard delivery. It reaches every city, town and village that the courier serves.</p>
      </>
    ),
  },
  {
    id: "timing",
    title: "How long it takes",
    body: (
      <>
        <p>Orders are confirmed and boxed {STORE.hours}. The delivery time counts working days from the moment the parcel leaves us, so an order confirmed on Friday evening starts moving on Saturday or Monday.</p>
        <p>Public holidays, heavy rain and sale periods can add a day or two. If your parcel is late we tell you, rather than leaving you wondering.</p>
      </>
    ),
  },
  {
    id: "tracking",
    title: "Tracking your order",
    body: (
      <>
        <p>
          Every order has a number that starts with BD-. Enter it on <TLink href="/track-order">Track an order</TLink> with the email or phone from checkout and you see each step: placed, confirmed, boxed, shipped, out for delivery and delivered.
        </p>
        <p>
          Have an account? Every order is listed in <TLink href="/account?tab=orders">your account</TLink> automatically.
        </p>
      </>
    ),
  },
  {
    id: "arrival",
    title: "When it arrives",
    body: (
      <>
        <p>The courier calls the phone number on your order before delivery, so please keep it on. If nobody can receive the parcel they try again the next working day.</p>
        <ul>
          <li>
            <strong>Cash on delivery:</strong> keep the exact amount ready. You can check the parcel before paying.
          </li>
          <li>
            <strong>Bank transfer:</strong> nothing to pay at the door. We ship once the transfer has reached us.
          </li>
          <li>
            <strong>Wrong address or number:</strong> contact us as soon as you notice and we will update it before the parcel is handed over.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "outside",
    title: "Outside Pakistan",
    body: <p>We deliver within Pakistan only for now. When international delivery starts it will be listed here first.</p>,
  },
];

export default function ShippingPage() {
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Shipping" }]}
        eyebrow="Delivery"
        title={<>Shipping <em>and delivery</em></>}
        intro={`Free standard delivery over ${formatPKR(STORE.freeShippingThreshold)}. Cash on delivery everywhere we ship.`}
        aside={
          <div className="hidden items-center gap-6 rounded-full bg-surface px-7 py-4 shadow-paper ring-1 ring-fg/5 md:flex">
            <span className="flex items-center gap-2.5 text-[0.9rem] font-semibold">
              <Clock className="h-4 w-4" aria-hidden="true" /> 1–5 working days
            </span>
            <span className="flex items-center gap-2.5 text-[0.9rem] font-semibold">
              <MapPin className="h-4 w-4" aria-hidden="true" /> All of Pakistan
            </span>
          </div>
        }
      />
      <LegalLayout sections={sections} updated={UPDATED} />
    </>
  );
}
