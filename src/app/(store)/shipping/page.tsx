import { Clock, MapPin, PackageCheck, Truck } from "lucide-react";
import { PolicyPage, policyMetadata } from "@/components/pages/PolicyPage";
import { deliveryOptions } from "@/lib/store-settings";
import { formatPKR } from "@/lib/format";
import { getCatalogApi } from "@/server/web/catalog";

export const generateMetadata = () => policyMetadata("shipping");

/** The text is editable (Content → Pages); the fee cards and the express city list always come from Settings. */
export default async function ShippingPage() {
  const { settings } = await getCatalogApi();
  const options = deliveryOptions(settings);
  const express = options.find((o) => o.id === "express");
  const days = options.flatMap((o) => (o.eta.match(/\d+/g) ?? []).map(Number));
  const range = days.length ? `${Math.min(...days)}–${Math.max(...days)} working days` : "";
  const before = (
    <section className="card p-6 sm:p-10" aria-labelledby="delivery-options-h">
      <h2 id="delivery-options-h" className="display-sm">Delivery options</h2>
      <p className="mt-4 text-[1rem] leading-[1.8] text-fg/85">Two ways to get your order. The fee for your address and basket is always shown in your bag and at checkout before you pay.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {options.map((d) => (
          <div key={d.id} className="rounded-2xl bg-fg/[0.04] p-5">
            <p className="flex items-center gap-2.5 font-display text-[1.05rem] font-bold">
              {d.id === "express" ? <Truck className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" /> : <PackageCheck className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />}
              {d.label}
            </p>
            <p className="tnum mt-3 text-[1.6rem] font-extrabold leading-none">{formatPKR(d.fee)}</p>
            <p className="mt-2 text-[0.9rem] text-muted">{d.eta}</p>
            {d.freeOver ? <p className="mt-3 text-[0.9rem] font-semibold text-ok">Free over {formatPKR(d.freeOver)}</p> : null}
            {d.note && <p className="mt-1 text-[0.9rem] text-muted">{d.note}</p>}
          </div>
        ))}
      </div>
      {express && settings.expressCities.length > 0 && (
        <p className="mt-6 text-[1rem] leading-[1.8] text-fg/85">
          {express.label} is offered in {settings.expressCities.join(", ")}. Anywhere else, choose standard delivery: it reaches every city, town and village the courier serves.
        </p>
      )}
    </section>
  );
  return (
    <PolicyPage
      slug="shipping"
      crumb="Shipping"
      eyebrow="Delivery"
      before={before}
      aside={
        <div className="hidden items-center gap-6 rounded-full bg-surface px-7 py-4 shadow-paper ring-1 ring-fg/5 md:flex">
          {range && (
            <span className="flex items-center gap-2.5 text-[0.9rem] font-semibold">
              <Clock className="h-4 w-4" aria-hidden="true" /> {range}
            </span>
          )}
          <span className="flex items-center gap-2.5 text-[0.9rem] font-semibold">
            <MapPin className="h-4 w-4" aria-hidden="true" /> All of Pakistan
          </span>
        </div>
      }
    />
  );
}
