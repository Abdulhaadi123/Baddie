import { ArrowRight } from "lucide-react";
import { GENDERS } from "@/data/catalog/taxonomy";
import { topForGender } from "@/lib/commerce/picks";
import { getCatalogApi } from "@/server/web/catalog";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { SectionTitle } from "@/components/ui/SectionTitle";

/** Three big doors: women, men, unisex. Each shows its most popular fragrance, and how many there are. */
export async function GenderTiles() {
  const catalog = await getCatalogApi();
  const doors = GENDERS.map((g) => ({ g, count: catalog.products.filter((x) => x.kind === "fragrance" && x.gender === g.id).length })).filter((d) => d.count > 0);
  if (doors.length === 0) return null;
  return (
    <section id="shop-by-who" className="section-y-sm" aria-labelledby="who-title">
      <div className="page-container">
        <SectionTitle eyebrow="Shop by who" id="who-title" title="Made for whoever is wearing it" />
        <ul className={`mt-12 grid gap-4 md:gap-5 ${doors.length >= 3 ? "md:grid-cols-3" : doors.length === 2 ? "md:grid-cols-2" : ""}`}>
          {doors.map(({ g, count: n }) => {
            const p = topForGender(catalog.products.filter((x) => x.gender === g.id), g.id);
            return (
              <li key={g.id}>
                <TLink href={`/shop?gender=${g.id}`} className="group relative isolate flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-[1.75rem] p-5 shadow-paper ring-1 ring-fg/5 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:shadow-lift sm:rounded-[2rem] sm:p-6 md:aspect-[3/4] lg:aspect-[4/5]" style={{ background: p?.wash }}>
                  {p && (
                    <span className="absolute inset-0 -z-10 transition-transform duration-[1100ms] ease-out-expo group-hover:scale-[1.05]">
                      <ProductImage product={p} sizes="(min-width: 768px) 33vw, 92vw" fit="cover" className="origin-bottom scale-[1.08]" />
                    </span>
                  )}
                  <span className="tnum self-start rounded-full bg-white/90 px-3.5 py-1.5 font-display text-[0.8rem] font-bold shadow-paper">{n} {n === 1 ? "fragrance" : "fragrances"}</span>
                  <span>
                    <span className="display-md block">{g.title}</span>
                    <span className="mt-2 block max-w-[28ch] text-[0.95rem] leading-snug text-fg/75">{g.blurb}</span>
                    <span className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white/95 px-5 font-display text-[0.92rem] font-bold shadow-paper transition-colors group-hover:bg-fg group-hover:text-bg">
                      Shop {g.id} <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                  </span>
                </TLink>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
