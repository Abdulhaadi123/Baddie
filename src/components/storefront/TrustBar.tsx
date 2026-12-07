import { Banknote, Landmark, RotateCcw, Truck } from "lucide-react";
import { STORE } from "@/data/store";
import { formatPKR } from "@/lib/format";

const ITEMS = [
  { icon: Truck, title: "Delivery across Pakistan", text: `Free over ${formatPKR(STORE.freeShippingThreshold)}` },
  { icon: Banknote, title: "Cash on delivery", text: "Pay when the parcel arrives" },
  { icon: Landmark, title: "Bank transfer", text: "Clearly explained, no surprises" },
  { icon: RotateCcw, title: `${STORE.returnWindowDays}-day returns`, text: "On unopened boxes" },
] as const;

/** Four promises, right under the hero. */
export function TrustBar() {
  return (
    <section className="pt-6 sm:pt-8" aria-label="Why shop with BADDIE">
      <div className="page-container">
        <ul className="card grid grid-cols-2 gap-x-6 gap-y-6 px-6 py-7 sm:px-8 lg:grid-cols-4 lg:px-10">
        {ITEMS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-2">
              <Icon className="h-[1.3rem] w-[1.3rem] text-flag" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[1.02rem] font-bold leading-tight">{title}</span>
              <span className="mt-0.5 block text-sm text-muted">{text}</span>
            </span>
          </li>
        ))}
        </ul>
      </div>
    </section>
  );
}
