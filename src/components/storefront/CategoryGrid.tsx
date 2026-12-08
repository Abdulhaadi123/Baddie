import { getCatalogApi } from "@/server/web/catalog";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";

const SHOWN = 10;

/** Shop by category: ten tiles with a studio render of the cover fragrance, and chips for the rest. */
export async function CategoryGrid() {
  const catalog = await getCatalogApi();
  // a category with nothing in it would be a dead end, so only the ones that hold products are shown
  const categories = catalog.categories.filter((c) => c.count > 0);
  const tiles = categories.slice(0, SHOWN);
  if (tiles.length === 0) return null;
  return (
    <section className="theme-white section-y-sm" aria-labelledby="cats-title">
      <div className="page-container">
        <SectionTitle eyebrow="Shop by category" id="cats-title" title="Find your kind of fragrance" actions={<ArrowLink href="/shop">All {categories.length} categories</ArrowLink>} />
        <ul className="mt-12 grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
          {tiles.map((c) => {
            const cover = catalog.byId.get(c.cover);
            const n = c.count;
            return (
              <li key={c.id}>
                <TLink href={c.href} className="group block h-full">
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-[1.75rem] shadow-paper ring-1 ring-fg/5 transition-all duration-500 ease-out-expo group-hover:-translate-y-1 group-hover:shadow-lift" style={{ background: c.wash }}>
                    {cover && (
                      <span className="absolute inset-0 transition-transform duration-[900ms] ease-out-expo group-hover:scale-[1.06]">
                        <ProductImage product={cover} sizes="(min-width: 1024px) 18vw, 45vw" fit="cover" />
                      </span>
                    )}
                  </span>
                  <span className="mt-4 flex items-baseline justify-between gap-3 px-1">
                    <span className="font-display text-[1.12rem] font-bold leading-tight transition-colors group-hover:text-flag">{c.name}</span>
                    {n > 0 && <span className="tnum shrink-0 text-xs text-muted">{n}</span>}
                  </span>
                  <span className="mt-1 block px-1 text-[0.86rem] leading-snug text-muted">{c.blurb}</span>
                </TLink>
              </li>
            );
          })}
        </ul>
        <ul className="no-scrollbar -mx-[var(--gutter)] mt-8 flex gap-2.5 overflow-x-auto px-[var(--gutter)] pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" aria-label="More categories">
          {categories.slice(SHOWN).map((c) => (
            <li key={c.id} className="shrink-0">
              <TLink href={c.href} className="inline-flex h-11 items-center rounded-full bg-surface px-5 font-display text-[0.9rem] font-bold ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                {c.name}
              </TLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
