import { ArrowRight, Box } from "lucide-react";
import { FAMILIES } from "@/data/catalog/taxonomy";
import type { LineId } from "@/data/catalog/taxonomy";
import { topForLine } from "@/lib/commerce/picks";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";
import { getCatalogApi, getDescriptions } from "@/server/web/catalog";
import { ProductImage } from "@/components/product/ProductImage";
import { Button } from "@/components/ui/Button";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TLink } from "@/components/shell/Transition";

/** One chapter per bottle design: the best-loved fragrance of each product line, whichever that is today. */
const CHAPTERS: { line: LineId; label: string }[] = [
  { line: "flag", label: "The roll-on" },
  { line: "signature", label: "The signature flacon" },
  { line: "luxury", label: "The luxury extrait" },
  { line: "toilette", label: "The everyday eau de toilette" },
];
const COUNT_WORDS = ["", "One bottle", "Two bottles, two moods", "Three bottles, three moods", "Four bottles, four moods"];

/** One fragrance per bottle design, each with its own chapter: the render, the story, the notes and two ways in (the page, or the 3D box). */
export async function PerfumeShowcase() {
  const catalog = await getCatalogApi();
  const picks = CHAPTERS.flatMap(({ line, label }) => {
    const p = topForLine(catalog.products, line);
    return p ? [{ p, label }] : [];
  });
  if (picks.length === 0) return null;
  const descriptions = await getDescriptions(picks.map((x) => x.p.id));
  return (
    <section id="showcase" className="section-y-sm" aria-labelledby="showcase-title">
      <div className="page-container">
        <SectionTitle eyebrow={COUNT_WORDS[picks.length] ?? "Meet the bottles"} id="showcase-title" title="Meet the house" intro="Every BADDIE fragrance has its own bottle, its own note pyramid and its own box. Start with one of these." />
        <ol className="mt-14 flex flex-col gap-y-16 lg:gap-y-24">
          {picks.map(({ p, label }, i) => {
            const id = p.id;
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
                  <p className="mt-6 max-w-[48ch] leading-relaxed text-muted">{descriptions.get(p.id) || p.tagline}</p>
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
