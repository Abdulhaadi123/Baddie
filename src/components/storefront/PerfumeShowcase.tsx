import { ArrowRight, Box } from "lucide-react";
import { FAMILIES, getProductDetail } from "@/data/catalog";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ProductImage } from "@/components/product/ProductImage";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TLink } from "@/components/shell/Transition";

const PICKS = [
  { id: "red-flag", label: "The roll-on" },
  { id: "velvet-riot", label: "The signature flacon" },
  { id: "gilded-rebel", label: "The luxury extrait" },
  { id: "citrus-riot", label: "The everyday eau de toilette" },
] as const;

/** One fragrance per bottle design, each with its own chapter: the render, the story, the notes and two ways in (the page, or the 3D box). */
export function PerfumeShowcase() {
  return (
    <section id="showcase" className="section-y-sm" aria-labelledby="showcase-title">
      <div className="page-container">
        <SectionTitle eyebrow="Four bottles, four moods" id="showcase-title" title="Meet the house" intro="Every BADDIE fragrance has its own bottle, its own note pyramid and its own box. Start with one of these." />
        <ol className="mt-14 flex flex-col gap-y-16 lg:gap-y-24">
          {PICKS.map(({ id, label }, i) => {
            const p = getProductDetail(id);
            if (!p) return null;
            const family = FAMILIES.find((f) => f.id === p.families[0]);
            const flip = i % 2 === 1;
            return (
              <li key={id} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14">
                <TLink href={`/product/${p.slug}`} className={cn("group relative block aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift ring-1 ring-fg/5 lg:col-span-6", flip ? "lg:order-2" : "lg:order-1")} style={{ background: p.wash }} data-cursor="View">
                  <span className="absolute inset-0 transition-transform duration-[1200ms] ease-out-expo group-hover:scale-[1.04]">
                    <ProductImage product={p} sizes="(min-width: 1024px) 46vw, 92vw" fit="cover" className="origin-center scale-[1.06]" />
                  </span>
                  <span className="absolute left-4 top-4 rounded-full bg-white/95 px-4 py-2 font-display text-[0.8rem] font-extrabold shadow-paper">{label}</span>
                </TLink>
                <div className={cn("lg:col-span-5", flip ? "lg:order-1 lg:col-start-2" : "lg:order-2 lg:col-start-8")}>
                  <p className="eyebrow tnum flex items-center gap-3 text-muted">
                    <span className="text-flag">No. {String(i + 1).padStart(2, "0")}</span>
                    <span className="h-px w-8 bg-line" aria-hidden="true" />
                    {p.concentration} · {p.format}
                  </p>
                  <h3 className="display-lg mt-5">{p.name}</h3>
                  <p className="voice mt-3 text-2xl text-muted">{p.tagline}</p>
                  <p className="mt-6 max-w-[48ch] leading-relaxed text-muted">{p.description}</p>
                  <dl className="mt-8 grid max-w-[34rem] grid-cols-3 gap-x-6 rounded-[1.4rem] bg-surface-2 px-6 py-5 text-sm">
                    <div><dt className="eyebrow text-muted">Family</dt><dd className="mt-1.5">{family?.name ?? "—"}</dd></div>
                    <div><dt className="eyebrow text-muted">Opens with</dt><dd className="mt-1.5">{p.notes.top.slice(0, 2).join(", ")}</dd></div>
                    <div><dt className="eyebrow text-muted">Dries to</dt><dd className="mt-1.5">{p.notes.base.slice(0, 2).join(", ")}</dd></div>
                  </dl>
                  <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                    <span className="tnum font-display text-2xl font-bold">{formatPKR(p.salePrice ?? p.price)}</span>
                    <Button href={`/product/${p.slug}`} variant="solid" icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>View fragrance</Button>
                    <TLink href={`/unbox?p=${p.slug}`} className="group inline-flex h-12 items-center gap-2 rounded-full px-5 font-display text-[0.92rem] font-bold ring-2 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                      <Box className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Unbox it in 3D
                    </TLink>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
