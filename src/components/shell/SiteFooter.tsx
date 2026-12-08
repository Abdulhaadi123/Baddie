"use client";

import { usePathname } from "next/navigation";
import { ArrowUpRight, Banknote, Landmark, Mail, MapPin, Phone, RotateCcw, Truck } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { formatPKR } from "@/lib/format";
import { paymentOptions, socialLinks, whatsappLink } from "@/lib/store-settings";
import { NewsletterForm } from "./NewsletterForm";
import { TLink } from "./Transition";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { href: "/shop", label: "All fragrances" },
      { href: "/shop?gender=women", label: "Women’s perfumes" },
      { href: "/shop?gender=men", label: "Men’s perfumes" },
      { href: "/shop?gender=unisex", label: "Unisex fragrances" },
      { href: "/shop?conc=edp", label: "Eau de Parfum" },
      { href: "/shop?conc=edt", label: "Eau de Toilette" },
    ],
  },
  {
    title: "Discover",
    links: [
      { href: "/shop?list=best", label: "Best sellers" },
      { href: "/shop?list=new", label: "New arrivals" },
      { href: "/shop?list=trending", label: "Trending fragrances" },
      { href: "/unbox", label: "The 3D unboxing" },
      { href: "/#discover", label: "Find your flag" },
      { href: "/about", label: "Our story" },
    ],
  },
  {
    title: "Help",
    links: [
      { href: "/track-order", label: "Track an order" },
      { href: "/shipping", label: "Shipping & delivery" },
      { href: "/returns", label: "Returns & refunds" },
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: "Contact us" },
      { href: "/account", label: "My account" },
    ],
  },
] as const;


/** Quiet footer on checkout, full footer everywhere else. */
export function SiteFooter() {
  const pathname = usePathname();
  const year = new Date().getFullYear();
  const { settings, collections } = useCatalog();
  const wa = whatsappLink(settings);
  const socials = socialLinks(settings);
  const promises = [
    ...(settings.freeShippingThreshold > 0 ? [{ icon: Truck, label: `Free delivery over ${formatPKR(settings.freeShippingThreshold)}` }] : []),
    ...paymentOptions(settings).map((m) => ({ icon: m.id === "cod" ? Banknote : Landmark, label: m.label })),
    ...(settings.returnWindowDays > 0 ? [{ icon: RotateCcw, label: `${settings.returnWindowDays}-day returns` }] : []),
  ].slice(0, 4);
  // the collections column follows the catalogue: the first five collections, then the full list
  const columns = [
    COLUMNS[0],
    { title: "Collections", links: [...collections.slice(0, 5).map((c) => ({ href: `/collections/${c.id}`, label: c.name })), { href: "/collections", label: "All collections" }] },
    ...COLUMNS.slice(1),
  ];

  const legal = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="micro">
        © {year} {settings.name}. All rights reserved. Prices in PKR.
      </p>
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {[
          ["/privacy", "Privacy"],
          ["/terms", "Terms"],
          ["/shipping", "Shipping"],
          ["/returns", "Returns"],
        ].map(([href, label]) => (
          <li key={href}>
            <TLink href={href} className="micro underline-offset-4 hover:text-fg hover:underline">
              {label}
            </TLink>
          </li>
        ))}
      </ul>
    </div>
  );

  if (pathname === "/checkout") {
    return (
      <footer className="bg-surface-2 py-8">
        <div className="page-container">{legal}</div>
      </footer>
    );
  }

  return (
    <footer className="relative overflow-hidden rounded-t-[2.5rem] bg-surface-2 sm:rounded-t-[3rem]">
      {/* promise strip */}
      <ul className="page-container grid grid-cols-2 gap-3 pb-2 pt-10 lg:grid-cols-4">
        {promises.map(({ icon: Icon, label }) => (
          <li key={label} className="flex items-center gap-3 rounded-full bg-white px-5 py-3.5 text-[0.9rem] font-semibold shadow-paper ring-1 ring-fg/5">
            <Icon className="h-[1.15rem] w-[1.15rem] shrink-0 text-flag" strokeWidth={1.7} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>

      <div className="page-container pt-[clamp(2.5rem,4vw,3.5rem)]">
        <div className="grid gap-12 lg:grid-cols-[1.05fr_1.6fr] lg:gap-16">
          <div className="rounded-[2rem] bg-white p-8 shadow-paper ring-1 ring-fg/5 sm:p-10 lg:self-start">
            <TLink href="/" aria-label="BADDIE, home" className="inline-block">
              <Wordmark label={null} className="h-6 w-auto text-fg" />
            </TLink>
            <h2 className="display-md mt-8 max-w-[16ch]">
              First to know. <em>First to wear.</em>
            </h2>
            <p className="lead mt-4 max-w-[40ch]">New flags, limited batches and restocks, before anyone else hears. Nothing else, ever.</p>
            <div className="mt-7 max-w-md">
              <NewsletterForm id="footer-newsletter" />
            </div>
            <ul className="mt-9 grid gap-3 text-[0.92rem]">
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
                <a href={`mailto:${settings.email}`} className="underline-offset-4 hover:underline">
                  {settings.email}
                </a>
              </li>
              {wa && (
                <li className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                    WhatsApp us
                  </a>
                </li>
              )}
              <li className="flex items-center gap-3 text-muted">
                <MapPin className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                {settings.hours}
              </li>
            </ul>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <h3 className="eyebrow text-muted">{col.title}</h3>
                <ul className="mt-5 grid gap-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <TLink href={l.href} className="text-[0.95rem] underline-offset-4 transition-colors hover:text-flag hover:underline">
                        {l.label}
                      </TLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t border-line pt-8">
          <p className="eyebrow text-muted">{settings.tagline}</p>
          {socials.length > 0 ? (
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {socials.map((s) => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 font-display text-sm font-bold shadow-paper transition-colors hover:bg-fg hover:text-bg">
                    {s.label} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="eyebrow text-muted">Tag your look #WearTheWarning</p>
          )}
        </div>

        <div className="mt-8 border-t border-line py-6">{legal}</div>
      </div>

      {/* the giant stencil, cropped by the bottom edge */}
      <div aria-hidden="true" className="pointer-events-none select-none px-[var(--gutter)]">
        <Wordmark label={null} className="mx-auto -mb-[3.2%] w-full max-w-[calc(var(--content-max))] text-fg/[0.07]" />
      </div>
    </footer>
  );
}
