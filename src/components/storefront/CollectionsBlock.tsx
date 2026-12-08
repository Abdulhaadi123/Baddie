import { ArrowRight } from "lucide-react";
import { getCatalogApi } from "@/server/web/catalog";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";

/** Featured collections: curated groups with three products from each. */
export async function CollectionsBlock() {
  const catalog = await getCatalogApi();
  const featured = catalog.collections.slice(0, 3);
  const more = catalog.collections.slice(3, 8);
  if (featured.length === 0) return null;
  return (
    <section className="theme-bone section-y-sm" aria-labelledby="collections-title">
      <div className="page-container">
        <SectionTitle eyebrow="Featured collections" id="collections-title" title="Hand-picked, by mood and moment" actions={<ArrowLink href="/collections">All collections</ArrowLink>} />
        <ul className="mt-12 grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-3">
          {featured.map((c) => {
            const items = catalog.pick(c.productIds).slice(0, 3);
            return (
              <li key={c.id}>
                <TLink href={`/collections/${c.id}`} className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] p-7 shadow-paper ring-1 ring-fg/5 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:shadow-lift sm:rounded-[2rem] sm:p-9" style={{ background: c.wash }}>
                  <p className="eyebrow text-fg/70">{c.productIds.length} products</p>
                  <h3 className="display-md mt-3">{c.name}</h3>
                  <p className="mt-3 line-clamp-3 text-[0.95rem] leading-relaxed text-fg/75">{c.blurb}</p>
                  <div className="mt-8 flex -space-x-5 pt-1">
                    {items.map((p, i) => (
                      <span key={p.id} className="relative block aspect-[3/4] w-[34%] overflow-hidden rounded-2xl shadow-lift ring-4 ring-white/60 transition-transform duration-500 group-hover:-translate-y-1.5" style={{ zIndex: 3 - i, transitionDelay: `${i * 40}ms`, background: p.wash }}>
                        <ProductImage product={p} sizes="150px" />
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
        {more.length > 0 && (
        <ul className="no-scrollbar -mx-[var(--gutter)] mt-5 flex gap-3 overflow-x-auto px-[var(--gutter)] pb-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
          {more.map((c) => (
            <li key={c.id} className="shrink-0 lg:shrink">
              <TLink href={`/collections/${c.id}`} className="flex h-full min-w-[14rem] items-center justify-between gap-4 rounded-[1.4rem] bg-surface p-5 shadow-paper ring-1 ring-fg/5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                <span>
                  <span className="block font-display text-[1.05rem] font-bold leading-tight">{c.name}</span>
                  <span className="mt-1 block text-[0.8rem] leading-snug text-muted">{c.tagline}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </TLink>
            </li>
          ))}
        </ul>
        )}
      </div>
    </section>
  );
}
