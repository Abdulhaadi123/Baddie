import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { PageIntro } from "@/components/shop/PageIntro";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { CATEGORIES, COLLECTIONS, PRODUCT_BY_ID, categoryCount } from "@/data/catalog";

export const metadata: Metadata = {
  title: "Collections",
  description: "BADDIE collections: the Flag roll-ons, Signature eau de parfum, Luxury extraits, gift sets, discovery sets and limited editions.",
  alternates: { canonical: "/collections" },
};

export default function CollectionsPage() {
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Collections" }]}
        eyebrow="Hand-picked"
        title={
          <>
            Collections, by <em>mood</em> and moment
          </>
        }
        intro="Every collection is a short list we would actually give you: start with the one that sounds like your week."
      />

      <section className="section-y-sm" aria-label="All collections">
        <div className="page-container">
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {COLLECTIONS.map((c) => {
              const items = c.productIds.map((id) => PRODUCT_BY_ID[id]).filter(Boolean).slice(0, 3);
              return (
                <li key={c.id}>
                  <TLink href={`/collections/${c.id}`} className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] p-7 shadow-paper ring-1 ring-fg/5 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:shadow-lift sm:rounded-[2rem] sm:p-9" style={{ background: c.wash }}>
                    <p className="eyebrow text-fg/70">{c.productIds.length} products</p>
                    <h2 className="display-md mt-3">{c.name}</h2>
                    <p className="voice mt-2 text-[1.2rem] leading-snug text-fg/70">{c.tagline}</p>
                    <p className="mt-3 line-clamp-3 text-[0.95rem] leading-relaxed text-fg/75">{c.blurb}</p>
                    <div className="mt-8 flex -space-x-5 pt-1">
                      {items.map((p, i) => (
                        <span key={p.id} className="relative block aspect-[3/4] w-[34%] overflow-hidden rounded-2xl shadow-lift ring-4 ring-white/60 transition-transform duration-500 group-hover:-translate-y-1.5" style={{ zIndex: 3 - i, transitionDelay: `${i * 40}ms`, background: p.wash }}>
                          <ProductImage product={p} sizes="180px" />
                        </span>
                      ))}
                    </div>
                    <span className="mt-auto pt-8">
                      <span className="inline-flex h-11 items-center gap-2 rounded-full bg-white/90 px-5 font-display text-[0.92rem] font-bold shadow-paper transition-colors group-hover:bg-fg group-hover:text-bg">
                        Shop the collection <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
                      </span>
                    </span>
                  </TLink>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="section-y-sm" aria-labelledby="by-category">
        <div className="page-container">
          <SectionTitle eyebrow="Or browse by" id="by-category" title={<>Every <em>category</em></>} />
          <ul className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => (
              <li key={c.id}>
                <TLink href={c.href} className="flex h-full items-center gap-4 rounded-[1.4rem] bg-surface p-3 pr-5 shadow-paper ring-1 ring-fg/5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                  <span className="relative block aspect-[3/4] w-[3.6rem] shrink-0 overflow-hidden rounded-xl" style={{ background: c.wash }}>
                    {PRODUCT_BY_ID[c.cover] && <ProductImage product={PRODUCT_BY_ID[c.cover]} sizes="64px" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[0.98rem] font-bold leading-tight">{c.name}</span>
                    <span className="micro mt-1 block">{categoryCount(c)} products</span>
                  </span>
                </TLink>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
