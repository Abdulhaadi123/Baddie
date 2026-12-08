import { ArrowRight } from "lucide-react";
import { getCatalogApi } from "@/server/web/catalog";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ProductImage } from "@/components/product/ProductImage";
import { SectionTitle, ArrowLink } from "@/components/ui/SectionTitle";
import { TLink } from "@/components/shell/Transition";

/** Gift sets and discovery sets: the two ways to give (or try) more than one. */
export async function GiftingBlock() {
  const catalog = await getCatalogApi();
  const gifts = catalog.products.filter((p) => p.kind === "gift-set");
  const discovery = catalog.products.filter((p) => p.kind === "discovery-set");
  // link to the collection when there is one, otherwise to the shop filtered to that kind
  const hrefFor = (collection: string, kind: string) => (catalog.collectionById.has(collection) ? `/collections/${collection}` : `/shop?kind=${kind}`);
  const blocks = [
    { id: "gift-sets", title: "Gift sets", blurb: "Already wrapped in black. Full and travel sizes in one BADDIE carton, ready to give (or to keep).", items: gifts, href: hrefFor("gift-sets", "gift-set"), bg: "#f1dcd8" },
    { id: "discovery-sets", title: "Discovery sets", blurb: "Five minis per set. Wear each for a day, then choose the keeper.", items: discovery, href: hrefFor("discovery-sets", "discovery-set"), bg: "#efe3c4" },
  ].filter((b) => b.items.length > 0);
  if (blocks.length === 0) return null;
  return (
    <section id="gifting" className="section-y-sm" aria-labelledby="gift-title">
      <div className="page-container">
        <SectionTitle eyebrow="Gifting & discovery" id="gift-title" title="For giving, and for deciding" actions={<ArrowLink href="/shop?kind=gift-set,discovery-set">Shop all sets</ArrowLink>} />
        <div className={cn("mt-12 grid grid-cols-1 gap-4 sm:gap-5", blocks.length > 1 && "lg:grid-cols-2")}>
          {blocks.map((b) => (
            <div key={b.id} className="flex flex-col rounded-[1.75rem] p-6 shadow-paper ring-1 ring-fg/5 sm:rounded-[2rem] sm:p-9" style={{ background: b.bg }}>
              <h3 className="display-md">{b.title}</h3>
              <p className="mt-3 max-w-[44ch] leading-relaxed text-fg/75">{b.blurb}</p>
              <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {b.items.slice(0, 2).map((p) => (
                  <li key={p.id}>
                    <TLink href={`/product/${p.slug}`} className="group flex items-center gap-4 rounded-[1.4rem] bg-white/85 p-3 pr-4 shadow-paper transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lift">
                      <span className="relative block aspect-[3/4] w-[4.6rem] shrink-0 overflow-hidden rounded-2xl" style={{ background: p.wash }}>
                        <ProductImage product={p} sizes="80px" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-display text-[1.05rem] font-bold leading-tight">{p.name}</span>
                        <span className="mt-1 block text-[0.8rem] text-muted">{p.contains?.length ?? 0} fragrances</span>
                        <span className="tnum mt-1 block text-sm">{formatPKR(p.salePrice ?? p.price)}</span>
                      </span>
                    </TLink>
                  </li>
                ))}
              </ul>
              <TLink href={b.href} className="mt-8 inline-flex h-11 items-center gap-2 self-start rounded-full bg-fg px-5 font-display text-[0.92rem] font-bold text-bg transition-colors hover:bg-flag">
                Explore {b.title.toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </TLink>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
