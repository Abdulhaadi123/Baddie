"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { ProductImage } from "@/components/product/ProductImage";
import { VialArt } from "@/components/product/VialArt";
import { Button } from "@/components/ui/Button";
import { Pennant } from "@/components/ui/Pennant";
import { TLink } from "@/components/shell/Transition";
import { LazyScene } from "@/components/three/LazyScene";
import { RED_FLAG_SPEC } from "@/components/three/vial-spec";
import { HERO_PRODUCT, PRODUCT_BY_ID } from "@/data/catalog";
import { useSectionProgress } from "@/hooks/useSectionProgress";
import { formatPKR } from "@/lib/format";

const loadHero = () => import("@/components/three/scenes/HeroScene");

const PICKS = ["velvet-riot", "noir-intent", "gilded-rebel"] as const;

/** A slowly turning ring of small print around a pennant: the kind of detail a perfume house puts on a box. */
function Seal({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div className={className} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="h-full w-full animate-[spin_28s_linear_infinite] text-fg">
        <defs>
          <path id={`${id}-c`} d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
        </defs>
        <text fontSize="8.6" fontWeight="650" letterSpacing="3.1" fill="currentColor" fontFamily="var(--font-sans)">
          <textPath href={`#${id}-c`}>EXTRAIT DE PARFUM • WEAR THE WARNING • </textPath>
        </text>
      </svg>
      <Pennant className="absolute left-1/2 top-1/2 h-[26%] w-auto -translate-x-1/2 -translate-y-1/2 text-flag" />
    </div>
  );
}

/**
 * The first screen. A pinned stage on warm ivory: a huge ghosted BADDIE wordmark sits behind a real-time 3D Red Flag
 * that turns as you scroll, the headline lifts away, and the shop arrives. Three fragrances sit on the "floor" so there
 * is something to buy before anything else happens.
 */
export function HomeHero() {
  const trackRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const lettersRef = useRef<HTMLDivElement>(null);
  const progress = useSectionProgress(trackRef);
  /** how far down the stage the copy reaches (0..1); the bottle sits in whatever room is left beneath it on tall screens */
  const copy = useRef(0.5);
  const p = HERO_PRODUCT;
  const picks = PICKS.map((id) => PRODUCT_BY_ID[id]).filter(Boolean);

  // letters of the big wordmark rise once the intro has lifted (or straight away on a repeat visit)
  useEffect(() => {
    const el = lettersRef.current;
    if (!el) return;
    const delay = document.documentElement.getAttribute("data-intro") === "play" ? 2350 : 120;
    const t = window.setTimeout(() => el.setAttribute("data-in", ""), delay);
    return () => window.clearTimeout(t);
  }, []);

  // measure where the headline and buttons end, so the bottle never sits on top of them (3D scene and poster alike)
  useEffect(() => {
    const stage = stageRef.current;
    const el = copyRef.current;
    if (!stage || !el) return;
    const measure = () => {
      const bottom = el.offsetTop + el.offsetHeight + 12;
      copy.current = Math.min(1, bottom / Math.max(1, stage.clientHeight));
      stage.style.setProperty("--copy-b", `${Math.round(bottom)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <section ref={trackRef} aria-label="BADDIE, wear the warning" className="relative h-[165svh]" style={{ ["--p" as string]: 0 }}>
      <div ref={stageRef} className="sticky top-0 h-svh min-h-[42rem] overflow-hidden" style={{ background: "linear-gradient(180deg, #f9f6f0 0%, #f4ede1 100%)" }}>
        <div className="warm-glow absolute inset-0" aria-hidden="true" />
        {/* a soft blush sun behind the bottle */}
        <div
          className="absolute right-[2%] top-[10%] aspect-square w-[min(78vw,50rem)] rounded-full md:right-[4%]"
          style={{ background: "radial-gradient(circle at 50% 50%, rgb(232 72 78 / 0.2), rgb(232 72 78 / 0.07) 55%, transparent 70%)", transform: "translateY(calc(var(--p) * 12vh))" }}
          aria-hidden="true"
        />

        {/* giant ghosted wordmark behind the vial, cropped a hair by the bottom edge */}
        <div ref={lettersRef} className="hero-letters absolute inset-x-[var(--gutter)] -bottom-[0.9%] z-[1]" aria-hidden="true">
          <Wordmark label={null} className="w-full text-fg/[0.075]" />
        </div>

        {/* poster / no-WebGL fallback, and the 3D scene on top of it */}
        <div className="absolute inset-0 z-10" aria-hidden="true">
          <LazyScene
            className="absolute inset-0"
            load={loadHero}
            sceneProps={{ spec: RED_FLAG_SPEC, progress, copy }}
            nearMargin="40%"
            fallback={
              <div className="absolute inset-0">
                {/* tall screens: centred in the room under the copy. wide screens: to the right of it. (same rule as the scene) */}
                <div className="absolute left-1/2 aspect-[3/4] -translate-x-1/2 -translate-y-1/2 [height:calc((100%_-_var(--copy-b,52%))*0.84)] [top:calc((100%_+_var(--copy-b,52%))/2)] [@media(min-aspect-ratio:5/4)]:left-[67%] [@media(min-aspect-ratio:5/4)]:top-[52%] [@media(min-aspect-ratio:5/4)]:h-[96%]">
                  <VialArt spec={RED_FLAG_SPEC} glow={false} />
                </div>
              </div>
            }
          />
        </div>

        {/* copy */}
        <div
          className="page-container pointer-events-none absolute inset-0 z-20 flex flex-col justify-start pt-[calc(var(--header-h)+clamp(1rem,4.5svh,3.5rem))]"
          style={{ opacity: "calc(1 - var(--p) * 1.9)", transform: "translateY(calc(var(--p) * -9vh))" }}
        >
          <div ref={copyRef} className="pointer-events-auto max-w-[44rem]">
            <p className="eyebrow rise flex items-center gap-3 text-muted" style={{ ["--d" as string]: "0.1s" }}>
              <Pennant className="h-3 w-auto text-flag" />
              The new house of extrait de parfum
            </p>
            <h1 className="display-xl rise mt-4 md:mt-6" style={{ ["--d" as string]: "0.25s" }}>
              <span className="-mr-[0.07em]">W</span>ear the
              <br />
              <em className="text-flag">warning.</em>
            </h1>
            <p className="lead rise mt-5 max-w-[38ch] md:mt-7 [@media(max-height:800px)]:hidden" style={{ ["--d" as string]: "0.45s" }}>
              Women’s, men’s and unisex fragrances in <span className="whitespace-nowrap">roll-ons</span>, flacons and faceted glass. Matte black boxes. A flash of red where it counts.
            </p>
            <div className="rise mt-6 flex flex-wrap gap-3 md:mt-8" style={{ ["--d" as string]: "0.6s" }}>
              <Button href="/shop" variant="solid" size="lg" className="max-sm:px-5" icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />} data-cursor="Shop" aria-label="Shop all fragrances">
                <span className="sm:hidden">Shop all</span>
                <span className="max-sm:hidden">Shop all fragrances</span>
              </Button>
              <Button href="/unbox" variant="ghost" size="lg" className="max-sm:px-5">
                Open the box
              </Button>
            </div>
          </div>
        </div>

        {/* right-hand details, clear of the wordmark */}
        <div className="page-container pointer-events-none absolute inset-x-0 top-[44%] z-20 hidden justify-end md:flex" style={{ opacity: "calc(1 - var(--p) * 3)" }}>
          <div className="flex flex-col items-end gap-8 text-right">
            <TLink href={`/product/${p.slug}`} className="pointer-events-auto block" data-cursor="View">
              <span className="eyebrow block text-muted">The first flag</span>
              <span className="display-sm mt-1 block">{p.name}</span>
              <span className="micro tnum">{formatPKR(p.price)} · 10 ml roll-on</span>
            </TLink>
            <p className="eyebrow flex items-center gap-3 text-muted">
              Scroll, the bottle turns <ArrowDown className="h-3.5 w-3.5 animate-bounce" aria-hidden="true" />
            </p>
          </div>
        </div>
        <Seal className="pointer-events-none absolute right-[var(--gutter)] top-[calc(var(--header-h)+1.2rem)] z-20 hidden h-28 w-28 md:block lg:h-32 lg:w-32 xl:hidden 2xl:block" />

        {/* three to buy right now (wide screens) */}
        <ul className="absolute bottom-6 left-[var(--gutter)] z-20 hidden gap-3 lg:flex xl:left-[max(var(--gutter),calc((100vw-var(--content-max))/2))]" aria-label="Popular fragrances" style={{ opacity: "calc(1 - var(--p) * 3)" }}>
          {picks.map((q) => (
            <li key={q.id}>
              <TLink href={`/product/${q.slug}`} data-cursor="View" className="group flex w-[14.5rem] items-center gap-3 rounded-[1.4rem] bg-white/90 p-2 pr-4 shadow-lift ring-1 ring-fg/5 backdrop-blur-sm transition-transform duration-300 hover:-translate-y-1" aria-label={`${q.name}, ${formatPKR(q.salePrice ?? q.price)}`}>
                <span className="relative block aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-xl" style={{ background: q.wash }}>
                  <ProductImage product={q} sizes="56px" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-[1rem] font-bold leading-tight">{q.name}</span>
                  <span className="tnum block text-[0.82rem] text-muted">{formatPKR(q.salePrice ?? q.price)}</span>
                </span>
              </TLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
