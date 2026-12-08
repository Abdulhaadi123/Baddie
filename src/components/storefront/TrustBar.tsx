import { Banknote, Landmark, RotateCcw, Truck, type LucideIcon } from "lucide-react";
import { paymentOptions } from "@/lib/store-settings";
import { formatPKR } from "@/lib/format";
import { getCatalogApi } from "@/server/web/catalog";

interface Item {
  icon: LucideIcon;
  title: string;
  text: string;
}

/** Four promises, right under the hero. They describe what the shop is actually set up to do (Settings in the admin panel). */
export async function TrustBar() {
  const { settings } = await getCatalogApi();
  const methods = paymentOptions(settings);
  const items: Item[] = [
    { icon: Truck, title: "Delivery across Pakistan", text: settings.freeShippingThreshold > 0 ? `Free over ${formatPKR(settings.freeShippingThreshold)}` : "Tracked to your door" },
    ...methods.map((m): Item =>
      m.id === "cod"
        ? { icon: Banknote, title: m.label, text: "Pay when the parcel arrives" }
        : { icon: Landmark, title: m.label, text: "Clearly explained, no surprises" }
    ),
    ...(settings.returnWindowDays > 0 ? [{ icon: RotateCcw, title: `${settings.returnWindowDays}-day returns`, text: "On unopened boxes" } satisfies Item] : []),
  ].slice(0, 4);
  return (
    <section className="pt-6 sm:pt-8" aria-label="Why shop with BADDIE">
      <div className="page-container">
        <ul className="card grid grid-cols-2 gap-x-6 gap-y-6 px-6 py-7 sm:px-8 lg:grid-cols-4 lg:px-10">
          {items.map(({ icon: Icon, title, text }) => (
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
