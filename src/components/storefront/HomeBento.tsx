import { ArrowRight } from "lucide-react";
import { PRODUCT_BY_ID } from "@/data/catalog";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ProductImage } from "@/components/product/ProductImage";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TLink } from "@/components/shell/Transition";

function Tile({ href, label, className, style, children }: { href: string; label: string; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <TLink
      href={href}
      aria-label={label}
      style={style}
      className={cn("group relative isolate flex overflow-hidden rounded-[1.75rem] shadow-paper ring-1 ring-fg/5 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:shadow-lift sm:rounded-[2rem]", className)}
    >
      {children}
    </TLink>
  );
}

/** A product picture cropped like a sticker in the corner of a tile. */
function Sticker({ id, className, sizes }: { id: string; className?: string; sizes: string }) {
  const p = PRODUCT_BY_ID[id];
  if (!p) return null;
  return (
    <span aria-hidden="true" className={cn("absolute block aspect-[3/4] overflow-hidden rounded-[1.25rem] shadow-lift ring-4 ring-white/70 transition-transform duration-500 ease-out-expo group-hover:scale-105", className)} style={{ background: p.wash }}>
      <ProductImage product={p} sizes={sizes} />
    </span>
  );
}

/** "Start here": a shop-window grid with a featured fragrance, the welcome offer and the best ways in. */
export function HomeBento() {
  const featured = PRODUCT_BY_ID["red-flag"];
  const price = featured.salePrice ?? featured.price;
  return (
    <section aria-labelledby="start-title" className="section-y-sm">
      <div className="page-container">
        <SectionTitle eyebrow="Start here" id="start-title" title="Pick your way in" className="mb-10" />
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6 lg:grid-rows-[repeat(4,minmax(0,8.6rem))] xl:grid-rows-[repeat(4,minmax(0,9.8rem))]">
          {/* the featured fragrance */}
          <Tile href={`/product/${featured.slug}`} label={`${featured.name}, ${formatPKR(price)}. Best seller.`} className="col-span-2 aspect-[1/0.92] lg:col-span-4 lg:row-span-3 lg:aspect-auto" style={{ background: featured.wash }}>
            <span className="absolute inset-0 lg:left-auto lg:w-[58%]">
              <ProductImage product={featured} sizes="(min-width: 1024px) 30rem, 92vw" className="transition-transform duration-[1100ms] ease-out-expo group-hover:scale-[1.04]" />
            </span>
            <span className="absolute left-4 top-4 rounded-full bg-fg px-4 py-2 font-display text-[0.78rem] font-extrabold tracking-wide text-bg lg:left-9 lg:top-9">Best seller</span>
            {/* wide screens: the story sits beside the bottle */}
            <span className="relative z-10 hidden max-w-[42%] flex-col justify-end p-9 lg:flex">
              <span className="eyebrow text-fg/70">{featured.concentration} · {featured.format}</span>
              <span className="display-md mt-3">{featured.name}</span>
              <span className="voice mt-3 block text-xl text-fg/70">{featured.tagline}</span>
              <span className="mt-6 flex items-center gap-5">
                <span className="tnum font-display text-2xl">{formatPKR(price)}</span>
                <span className="inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 font-display text-[0.92rem] font-bold text-bg transition-colors group-hover:bg-flag">
                  Shop now <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </span>
            </span>
            {/* phones and tablets: a caption bar */}
            <span className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-[1.4rem] bg-white/95 py-3 pl-5 pr-3 shadow-lift backdrop-blur-sm lg:hidden">
              <span className="min-w-0">
                <span className="block truncate font-display text-[1.2rem] font-bold leading-tight">{featured.name}</span>
                <span className="mt-1 block text-sm text-muted">
                  {featured.concentration} · <span className="tnum text-fg">{formatPKR(price)}</span>
                </span>
              </span>
              <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-fg text-bg">
                <ArrowRight className="h-5 w-5" />
              </span>
            </span>
          </Tile>

          {/* new arrivals */}
          <Tile href="/shop?list=new" label="New arrivals" className="min-h-[11rem] lg:col-span-2 lg:row-span-2 lg:min-h-0" style={{ background: "#e3e9dc" }}>
            <span className="relative z-10 flex flex-col p-5">
              <span className="eyebrow text-fg/70">Just in</span>
              <span className="display-sm mt-1.5">New arrivals</span>
            </span>
            <span aria-hidden="true" className="absolute bottom-4 left-4 z-10 grid h-9 w-9 place-items-center rounded-full bg-fg text-bg transition-transform duration-300 group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" />
            </span>
            <Sticker id="citrus-riot" sizes="9rem" className="-bottom-6 -right-5 w-[58%] rotate-6 lg:w-[62%]" />
          </Tile>

          {/* the welcome offer */}
          <Tile href="/shop?sale=1" label="Welcome offer: 10% off with code BADDIE10" className="min-h-[11rem] bg-flag text-white lg:col-span-2 lg:row-span-2 lg:min-h-0">
            <span className="relative z-10 flex w-full flex-col p-5">
              <span className="eyebrow text-white/85">Welcome offer</span>
              <span className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display text-[clamp(2.8rem,4.4vw,3.9rem)] leading-none tracking-tight">10%</span>
                <span className="font-display text-xl">off</span>
              </span>
              <span className="mt-2 text-[0.9rem] leading-snug text-white/85">orders over {formatPKR(3000)}</span>
              <span className="mt-auto flex items-center justify-between gap-2 pt-3">
                <span className="rounded-full border-2 border-dashed border-white/70 px-3.5 py-1.5 font-display text-[0.85rem] font-extrabold tracking-[0.12em]">BADDIE10</span>
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </span>
          </Tile>

          {/* two ways in */}
          <Tile href="/shop?gender=women" label="Women's perfumes" className="min-h-[7.4rem] lg:col-span-2 lg:min-h-0" style={{ background: PRODUCT_BY_ID["velvet-riot"].wash }}>
            <span className="relative z-10 flex flex-col justify-center p-4 pr-[36%] sm:p-5 sm:pr-[36%]">
              <span className="display-sm leading-tight !text-[1.2rem]">Women’s</span>
              <span className="mt-2 inline-flex items-center gap-1 font-display text-[0.9rem] font-bold">Shop <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
            </span>
            <Sticker id="velvet-riot" sizes="7rem" className="-right-2 top-3 w-[30%] -rotate-3" />
          </Tile>
          <Tile href="/shop?gender=men" label="Men's perfumes" className="min-h-[7.4rem] lg:col-span-2 lg:min-h-0" style={{ background: PRODUCT_BY_ID["noir-intent"].wash }}>
            <span className="relative z-10 flex flex-col justify-center p-4 pr-[36%] sm:p-5 sm:pr-[36%]">
              <span className="display-sm leading-tight !text-[1.2rem]">Men’s</span>
              <span className="mt-2 inline-flex items-center gap-1 font-display text-[0.9rem] font-bold">Shop <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
            </span>
            <Sticker id="noir-intent" sizes="7rem" className="-right-2 top-3 w-[30%] rotate-3" />
          </Tile>
        </div>
      </div>
    </section>
  );
}
