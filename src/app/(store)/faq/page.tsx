import type { Metadata } from "next";
import { PageIntro } from "@/components/shop/PageIntro";
import { PROSE } from "@/components/pages/LegalLayout";
import { Accordion } from "@/components/ui/Accordion";
import { TLink } from "@/components/shell/Transition";
import { whatsappLink } from "@/lib/store-settings";
import { getSiteUrl } from "@/lib/site";
import { getCatalogApi, getFaq } from "@/server/web/catalog";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about ordering, payment, delivery, returns and the BADDIE fragrances.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const [{ settings }, FAQ] = await Promise.all([getCatalogApi(), getFaq()]);
  const wa = whatsappLink(settings, "Hello BADDIE, I have a question.");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: `${getSiteUrl()}/faq`,
    mainEntity: FAQ.flatMap((g) => g.items).map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "FAQ" }]}
        eyebrow="Help"
        title={<>Questions, <em>answered</em></>}
        intro="Ordering, paying, delivery and returns, in plain words. Cannot find yours? Ask us."
      >
        <nav aria-label="Question topics" className="flex flex-wrap gap-2.5">
          {FAQ.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="chip">
              {g.title}
            </a>
          ))}
        </nav>
      </PageIntro>

      <div className="page-container grid items-start gap-10 pb-16 pt-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14 lg:pb-24">
        <div className="min-w-0 space-y-8">
          {FAQ.map((g, gi) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`} className="card scroll-mt-[calc(var(--header-h)+1rem)] p-6 sm:p-9">
              <h2 id={`${g.id}-h`} className="display-sm">
                {g.title}
              </h2>
              <div className="mt-4">
                {g.items.map((item, i) => (
                  <Accordion key={item.id} title={item.q} defaultOpen={gi === 0 && i === 0}>
                    <div className={PROSE}>
                      <p>{item.a}</p>
                      {item.linkLabel && item.linkHref && (
                        <p>
                          <TLink href={item.linkHref}>{item.linkLabel} →</TLink>
                        </p>
                      )}
                    </div>
                  </Accordion>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="card p-6 sm:p-8 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]" aria-label="Still need help">
          <h2 className="display-sm">Still need a hand?</h2>
          <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">Message us with your order number if you have one. We reply {settings.hours}.</p>
          <div className="mt-6 grid gap-3">
            <TLink href="/contact" className="btn btn-solid w-full">
              Contact us
            </TLink>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost w-full">
                WhatsApp us
              </a>
            )}
            <TLink href="/track-order" className="btn btn-ghost w-full">
              Track an order
            </TLink>
          </div>
        </aside>
      </div>
    </>
  );
}
