import type { ReactNode } from "react";
import { Heart, MapPin, PackageCheck } from "lucide-react";
import { ProductImage } from "@/components/product/ProductImage";
import { PRODUCT_BY_ID } from "@/data/catalog";

const PERKS = [
  { icon: PackageCheck, title: "Track every order", text: "Follow each parcel from the box to your door." },
  { icon: MapPin, title: "Addresses saved", text: "Check out in a couple of taps." },
  { icon: Heart, title: "A wishlist that stays", text: "Everything you hearted, in one place." },
];

/** The frame for login, sign-up and password reset: a brand panel on wide screens, the form in a card. */
export function AuthShell({ children, image = "red-flag" }: { children: ReactNode; image?: string }) {
  const p = PRODUCT_BY_ID[image];
  return (
    <div className="page-container grid items-stretch gap-6 pb-16 pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-8 lg:pb-24">
      <aside className="relative hidden min-h-[36rem] flex-col overflow-hidden rounded-[2rem] shadow-paper ring-1 ring-fg/5 lg:flex" style={{ background: p?.wash }}>
        <div className="relative z-10 p-10 pb-0">
          <p className="eyebrow flex items-center gap-3 text-fg/70">
            <span className="h-px w-8 bg-flag" aria-hidden="true" />
            Your BADDIE account
          </p>
          <ul className="mt-8 space-y-5">
            {PERKS.map((perk) => (
              <li key={perk.title} className="flex items-start gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80 shadow-paper">
                  <perk.icon className="h-[1.1rem] w-[1.1rem]" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-display text-[1.02rem] font-bold leading-tight">{perk.title}</span>
                  <span className="mt-1 block max-w-[30ch] text-[0.92rem] leading-snug text-fg/70">{perk.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {p && (
          <div className="relative mt-4 min-h-[18rem] flex-1">
            <ProductImage product={p} sizes="(min-width: 1024px) 40vw, 0px" />
          </div>
        )}
      </aside>
      <div className="card flex flex-col justify-center p-6 sm:p-10 lg:p-12">{children}</div>
    </div>
  );
}

/** The two-line heading inside the auth card. */
export function AuthHeading({ title, text }: { title: ReactNode; text?: ReactNode }) {
  return (
    <header className="mb-7">
      <h2 className="display-md">{title}</h2>
      {text && <p className="lead mt-3 max-w-[44ch]">{text}</p>}
    </header>
  );
}
