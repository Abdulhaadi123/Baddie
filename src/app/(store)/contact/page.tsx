import { Suspense } from "react";
import type { Metadata } from "next";
import { Clock, Mail, MapPin, MessageCircle, PackageSearch, Phone, RotateCcw } from "lucide-react";
import { ContactForm } from "@/components/pages/ContactForm";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { whatsappLink } from "@/lib/store-settings";
import { getCatalogApi } from "@/server/web/catalog";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Questions about an order, a fragrance or a return? Message BADDIE.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const { settings } = await getCatalogApi();
  const wa = whatsappLink(settings);
  const channels = [
    { icon: Mail, title: "Email", text: settings.email, href: `mailto:${settings.email}` },
    ...(settings.phone ? [{ icon: Phone, title: "Phone", text: settings.phone, href: `tel:${settings.phone.replace(/[^\d+]/g, "")}` }] : []),
    ...(wa ? [{ icon: MessageCircle, title: "WhatsApp", text: "Chat with us", href: wa, external: true }] : []),
  ] as { icon: typeof Mail; title: string; text: string; href: string; external?: boolean }[];
  return (
    <>
      <PageIntro crumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]} eyebrow="Talk to us" title={<>Say <em>hello</em></>} intro="A question about an order, a scent or a return? A real person reads every message." />
      <div className="page-container grid items-start gap-8 pb-16 pt-10 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-12 lg:pb-24">
        <Suspense fallback={<div className="card h-[34rem] animate-pulse" aria-busy="true" />}>
          <ContactForm />
        </Suspense>
        <aside className="space-y-5 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]" aria-label="Other ways to reach us">
          <div className="card p-6 sm:p-7">
            <h2 className="display-sm">Other ways</h2>
            <ul className="mt-5 grid gap-3">
              {channels.map((c) => (
                <li key={c.title}>
                  <a
                    href={c.href}
                    {...(c.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="flex items-center gap-4 rounded-2xl bg-fg/[0.04] px-4 py-3.5 transition-colors hover:bg-fg hover:text-bg"
                  >
                    <c.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-display text-[0.95rem] font-bold">{c.title}</span>
                      <span className="block truncate text-[0.88rem] opacity-70">{c.text}</span>
                    </span>
                  </a>
                </li>
              ))}
              <li className="flex items-center gap-4 rounded-2xl bg-fg/[0.04] px-4 py-3.5">
                <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-display text-[0.95rem] font-bold">Opening hours</span>
                  <span className="block text-[0.88rem] text-muted">{settings.hours}</span>
                </span>
              </li>
            </ul>
            {settings.address && (
              <p className="mt-4 flex items-start gap-3 text-[0.9rem] text-muted">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {settings.address}
              </p>
            )}
          </div>
          <div className="card p-6 sm:p-7">
            <h2 className="display-sm">Quick answers</h2>
            <ul className="mt-5 grid gap-2.5">
              <li>
                <TLink href="/track-order" className="flex items-center gap-3 text-[0.95rem] font-semibold underline-offset-4 hover:underline">
                  <PackageSearch className="h-4 w-4" aria-hidden="true" /> Where is my order?
                </TLink>
              </li>
              <li>
                <TLink href="/returns" className="flex items-center gap-3 text-[0.95rem] font-semibold underline-offset-4 hover:underline">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> How do returns work?
                </TLink>
              </li>
              <li>
                <TLink href="/faq" className="flex items-center gap-3 text-[0.95rem] font-semibold underline-offset-4 hover:underline">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" /> Read the FAQ
                </TLink>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
