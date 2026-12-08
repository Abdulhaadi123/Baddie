"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from "lucide-react";
import { NotesPyramid } from "@/components/product/NotesPyramid";
import { Price } from "@/components/product/Price";
import { VialArt } from "@/components/product/VialArt";
import { TLink } from "@/components/shell/Transition";
import { LazyScene } from "@/components/three/LazyScene";
import { STAGES, ZOOM_MAX, makeAnim, type UnboxAnim } from "@/components/three/unbox-state";
import type { ProductSummary } from "@/data/catalog";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import type { SitePhoto } from "@/lib/store-settings";
import { useInView } from "@/hooks/useInView";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { useLiveProduct } from "@/lib/commerce/live";
import { gsap } from "@/lib/gsap";
import { cn } from "@/lib/cn";
import { formatPKR } from "@/lib/format";

const loadScene = () => import("@/components/three/scenes/UnboxingScene");

/** What each scene of the film says. The 3D does the showing; this is the telling (and the screen-reader version). */
const COPY = (name: string) =>
  [
    { title: "Black. Matte. Waiting.", text: "Every BADDIE arrives in a matte black carton with the stencil on the lid. Take a moment with it, then open it." },
    { title: "Slowly.", text: "The lid lifts on its hinge. Red satin, a felt cradle, a ribbon pull. Nothing in here is an afterthought." },
    { title: "There it is.", text: `${name} rises out of its cradle and turns to the light: the cap, the glass, the print, all of it.` },
  ] as const;

/** Where the film ends up for each scene. */
const TARGETS: Record<number, Partial<UnboxAnim>> = {
  0: { shot: 1, lid: 0, lift: 0, drop: 0, shift: 0, light: 0.35 },
  1: { shot: 2, lid: 1, lift: 0, drop: 0, shift: 0, light: 0.55 },
  2: { shot: 3, lid: 1, lift: 1, drop: 1, shift: 0, light: 0.85 },
  3: { shot: 4, lid: 1, lift: 1, drop: 1, shift: 1, light: 1 },
  4: { shot: 4, lid: 1, lift: 1, drop: 1, shift: 1, light: 1 },
};

/** Where the film stands as each of the first three scenes begins (used to rewind when going back). */
const START: Record<number, Partial<UnboxAnim>> = {
  0: { shot: 0, lid: 0, lift: 0, drop: 0, shift: 0, light: 0.35 },
  1: { shot: 1, lid: 0, lift: 0, drop: 0, shift: 0, light: 0.35 },
  2: { shot: 2, lid: 1, lift: 0, drop: 0, shift: 0, light: 0.55 },
};

interface Props {
  /** the fragrance to unbox (the shop's hero product by default) */
  product?: ProductSummary;
  /** when given, the visitor can choose which flag to open before the box is opened */
  choices?: ProductSummary[];
  className?: string;
}

export function UnboxingExperience({ product, choices, className }: Props) {
  const { hero } = useCatalog();
  const start = product ?? hero;
  return start ? <Film product={start} choices={choices} className={className} /> : null;
}

function Film({ product: initial, choices, className }: Omit<Props, "product"> & { product: ProductSummary }) {
  const [productId, setProductId] = useState(initial.id);
  const live = useLiveProduct(productId);
  const product = live ?? initial;
  const spec = product.vial;
  const reduced = useReducedMotion();
  const add = useAddToBag();

  const root = useRef<HTMLElement>(null);
  const anim = useRef<UnboxAnim>(makeAnim());
  const [stage, setStage] = useState(0);
  const [maxStage, setMaxStage] = useState(0);
  const [variantId, setVariantId] = useState<string | undefined>(product.variants?.options[0]?.id);
  const [added, setAdded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const started = useRef(false);
  const calls = useRef<gsap.core.Tween[]>([]);
  const inView = useInView(root, "0px");

  useEffect(() => setVariantId(product.variants?.options[0]?.id), [product.id, product.variants?.options]);

  const stop = useCallback(() => {
    gsap.killTweensOf(anim.current);
    calls.current.forEach((c) => c.kill());
    calls.current = [];
  }, []);
  useEffect(() => stop, [stop]);

  /**
   * Run the film to a scene. Scenes 2 and 3 hand over to the next one on their own, so the story plays through like
   * a film; going back rewinds to the start of the scene first (the bottle sinks back into the box, the lid closes).
   */
  const play = useCallback(
    (to: number, from: number) => {
      stop();
      const a = anim.current;
      const k = reduced ? 0.01 : 1;
      setStage(to);
      setMaxStage((m) => Math.max(m, to));

      const forward = () => {
        const T = TARGETS[to];
        if (to === 0) {
          gsap.to(a, { shot: T.shot, light: T.light, duration: 7.5 * k, ease: "power2.out" });
        } else if (to === 1) {
          gsap.to(a, { lid: 1, duration: 2.3 * k, ease: "power2.inOut" });
          gsap.to(a, { shot: T.shot, light: T.light, duration: 2.1 * k, ease: "power2.inOut" });
          calls.current.push(gsap.delayedCall(Math.max(0.02, 3.2 * k), () => play(2, 1)));
        } else if (to === 2) {
          gsap.to(a, { lift: 1, drop: 1, duration: 3 * k, ease: "power2.inOut", delay: 0.15 * k });
          gsap.to(a, { shot: T.shot, light: T.light, duration: 2.6 * k, ease: "power2.inOut" });
          calls.current.push(gsap.delayedCall(Math.max(0.02, 3.7 * k), () => play(3, 2)));
        } else {
          gsap.to(a, { ...T, duration: 1.7 * k, ease: "power2.inOut" });
        }
      };

      if (to <= 2 && from > to) {
        a.spin = gsap.utils.wrap(-Math.PI, Math.PI, a.spin);
        gsap.to(a, { ...START[to], zoom: 1, tilt: 0, duration: 1.4 * k, ease: "power2.inOut", onComplete: forward });
        return;
      }
      forward();
    },
    [reduced, stop]
  );

  // the approach starts when the section first comes into view
  useEffect(() => {
    if (!inView || started.current) return;
    started.current = true;
    play(0, 0);
  }, [inView, play]);

  // pinch / ctrl-wheel zoom happens inside the canvas; mirror it into the slider while inspecting
  useEffect(() => {
    if (stage < 3) return;
    let raf = 0;
    const tick = () => {
      const z = anim.current.zoom;
      setZoom((prev) => (Math.abs(prev - z) > 0.01 ? z : prev));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  const goTo = (n: number) => {
    if (n === stage || n > maxStage) return;
    play(n, stage);
  };
  const open = useCallback(() => {
    if (stage !== 0) return;
    play(reduced ? 3 : 1, 0);
  }, [play, reduced, stage]);
  const replay = () => {
    setAdded(false);
    setMaxStage(0);
    play(0, stage);
  };
  const choose = (id: string) => {
    if (stage === 0) setProductId(id);
  };
  const setZoomBoth = (z: number) => {
    const v = Math.min(ZOOM_MAX, Math.max(1, z));
    anim.current.zoom = v;
    setZoom(v);
  };
  const buy = () => {
    const res = add(product.id, { variantId, openDrawer: false });
    if (res.ok) {
      setAdded(true);
      play(4, stage);
    }
  };

  // Space / Enter opens the box when nothing else has focus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stage !== 0 || !inView) return;
      const el = e.target as HTMLElement | null;
      if (el && el !== document.body) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, stage, inView]);

  const option = product.variants?.options.find((o) => o.id === variantId);
  const delta = option?.priceDelta ?? 0;
  const unit = (product.salePrice ?? product.price) + delta;
  const soldOut = product.stock <= 0;
  const copy =
    stage <= 2
      ? COPY(product.name)[stage]
      : stage === 3
        ? { title: product.name, text: product.tagline }
        : added
          ? { title: "In your bag.", text: "Checkout is two steps away. You pay in cash when it arrives." }
          : { title: `Take ${product.name} home.`, text: "Add it to your bag, or read the full story on its page." };
  const panelOpen = stage >= 3;
  const sceneProps = useMemo(() => ({ spec, anim, stage, onBoxActivate: open }), [spec, stage, open]);

  return (
    <section
      ref={root}
      aria-label={`Unboxing ${product.name}`}
      className={cn("relative isolate h-svh min-h-[40rem] overflow-hidden bg-[#f1ece1]", className)}
    >
      <div className="warm-glow absolute inset-0 opacity-70" aria-hidden="true" />

      {/* the film */}
      <div className="absolute inset-0 z-0" aria-hidden="true">
        <LazyScene
          className="absolute inset-0"
          load={loadScene}
          sceneProps={sceneProps}
          nearMargin="60%"
          fallback={<Poster stage={stage} product={product} />}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#f1ece1]/85 via-[#f1ece1]/10 to-transparent md:hidden" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-1/5 bg-gradient-to-t from-[#f1ece1]/80 to-transparent" aria-hidden="true" />

      {/* scene title */}
      <div className="page-container pointer-events-none absolute inset-x-0 top-0 z-10 pt-[calc(var(--header-h)+1rem)] md:pt-[calc(var(--header-h)+2rem)]">
        <div className="max-w-[26rem] md:max-w-[30rem]">
          <p className="eyebrow flex items-center gap-3 text-muted">
            <span className="tnum text-accent-text">{String(stage + 1).padStart(2, "0")}</span>
            <span aria-hidden="true" className="h-px w-8 bg-line" />
            <span>{STAGES[stage].label}</span>
          </p>
          <h2 key={stage} className="display-lg quiz-step mt-4 md:mt-5">
            {copy.title}
          </h2>
          {stage < 3 && (
            <p key={`t${stage}`} className="lead quiz-step mt-4 max-w-[36ch] [@media(max-height:760px)]:hidden">
              {copy.text}
            </p>
          )}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {STAGES[stage].label}. {copy.text}
      </p>

      {/* scene 1: the invitation */}
      {stage === 0 && (
        <div className="page-container absolute inset-x-0 bottom-[calc(var(--gutter)+2.8rem)] z-10 flex flex-col items-start gap-5 md:bottom-[7.5rem]">
          {choices && choices.length > 1 && <PickRail choices={choices} value={productId} onPick={choose} />}
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={open} className="btn btn-flag btn-lg" data-cursor="Open">
              Open the box <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="eyebrow hidden items-center gap-3 text-muted md:flex">
              <span aria-hidden="true" className="relative grid h-2.5 w-2.5 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-flag/70" />
                <span className="h-1.5 w-1.5 rounded-full bg-flag" />
              </span>
              or click the box
            </span>
          </div>
        </div>
      )}

      {/* scenes 2 and 3 play on their own; this is the way through for the impatient */}
      {(stage === 1 || stage === 2) && (
        <div className="page-container absolute inset-x-0 bottom-[calc(var(--gutter)+2.8rem)] z-10 md:bottom-[7.5rem]">
          <button type="button" onClick={() => play(3, stage)} className="inline-flex h-11 items-center rounded-full bg-white/80 px-5 font-display text-sm font-bold text-fg shadow-paper ring-1 ring-fg/10 transition-colors hover:bg-fg hover:text-bg">
            Skip to the details
          </button>
        </div>
      )}

      {/* scenes 4 and 5: details and purchase (right-hand panel on desktop, a sheet on phones) */}
      <aside
        aria-label={stage === 3 ? "Product details" : "Take it home"}
        className={cn(
          "absolute z-20 bg-white/92 shadow-lift ring-1 ring-fg/10 backdrop-blur-xl transition-[transform,opacity] duration-[900ms] [transition-timing-function:var(--ease-out-expo)]",
          "inset-x-0 bottom-0 max-h-[47svh] overflow-y-auto rounded-t-[2rem] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:left-auto md:right-3 md:top-[var(--header-h)] md:bottom-3 md:max-h-none md:w-[min(26rem,36vw)] md:rounded-[2rem] md:p-7",
          panelOpen ? "translate-y-0 opacity-100 md:translate-x-0" : "pointer-events-none translate-y-full opacity-0 md:translate-x-full md:translate-y-0"
        )}
        inert={!panelOpen}
        data-lenis-prevent
      >
        {stage === 3 && (
          <div key="inspect" className="quiz-step flex flex-col gap-5">
            <div className="max-md:order-1">
              <p className="eyebrow text-accent-text">{product.isLimited ? "Limited edition" : product.concentration}</p>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">
                {product.longevity} wear · {product.sillage} sillage
              </p>
            </div>
            <NotesPyramid notes={product.notes} compact className="max-md:order-4" />
            <div className="max-md:order-5">
              <p className="field-label">Inspect</p>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Zoom out" onClick={() => setZoomBoth(zoom - 0.3)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg">
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <input type="range" min={1} max={ZOOM_MAX} step={0.01} value={zoom} onChange={(e) => setZoomBoth(Number(e.target.value))} aria-label="Zoom" className="h-9 min-w-0 flex-1 accent-flag" />
                <button type="button" aria-label="Zoom in" onClick={() => setZoomBoth(zoom + 0.3)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="micro mt-3">Drag to turn it. Pinch, or hold Ctrl and scroll, to zoom. Double-click to reset.</p>
            </div>
            {product.variants && (
              <div role="radiogroup" aria-label="Size" className="flex flex-wrap gap-2 max-md:order-2">
                {product.variants.options.map((o) => (
                  <button key={o.id} type="button" role="radio" aria-checked={o.id === variantId} data-active={o.id === variantId} onClick={() => setVariantId(o.id)} className="chip">
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-baseline justify-between border-t border-line pt-5 max-md:order-3">
              <span className="eyebrow">Price</span>
              <Price price={unit} compareAt={product.salePrice ? product.price + delta : undefined} size="lg" />
            </div>
            <div className="grid gap-3 max-md:order-3">
              <button type="button" onClick={buy} disabled={soldOut} className="btn btn-flag btn-lg w-full">
                {soldOut ? "Sold out" : "Add to bag"}
              </button>
              <button type="button" onClick={() => play(4, 3)} className="btn btn-ghost w-full">
                Take it home <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button type="button" onClick={replay} className="eyebrow flex items-center gap-2 self-start text-muted transition-colors hover:text-fg md:hidden max-md:order-6">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Replay the unboxing
            </button>
          </div>
        )}

        {stage === 4 && (
          <div key="home" className="quiz-step flex flex-col gap-6">
            <p className="text-[0.95rem] leading-relaxed text-muted">{copy.text}</p>
            <dl className="grid gap-3 border-y border-line py-5 text-[0.95rem]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Fragrance</dt>
                <dd>{product.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Size</dt>
                <dd>{option?.label ?? "10 ml"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Price</dt>
                <dd className="tnum">{formatPKR(unit)}</dd>
              </div>
            </dl>
            <div className="grid gap-3">
              {added ? (
                <>
                  <TLink href="/checkout" className="btn btn-flag btn-lg w-full">
                    <Check className="h-4 w-4" aria-hidden="true" /> Checkout
                  </TLink>
                  <TLink href="/cart" className="btn btn-ghost w-full">
                    View bag
                  </TLink>
                </>
              ) : (
                <button type="button" onClick={buy} disabled={soldOut} className="btn btn-flag btn-lg w-full">
                  {soldOut ? "Sold out" : "Add to bag"}
                </button>
              )}
              <TLink href={`/product/${product.slug}`} className="btn btn-ghost w-full">
                See {product.name} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </TLink>
            </div>
            <button type="button" onClick={replay} className="eyebrow flex items-center gap-2 self-start text-muted transition-colors hover:text-fg">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Replay the unboxing
            </button>
          </div>
        )}
      </aside>

      {/* the five scenes, as a rail */}
      <nav aria-label="Unboxing scenes" className={cn("page-container pointer-events-none absolute inset-x-0 bottom-0 z-30 pb-[var(--gutter)] md:pb-8", panelOpen && "max-md:hidden")}>
        <ol className="pointer-events-auto flex max-w-fit items-center gap-1 md:gap-2">
          {STAGES.map((s, i) => {
            const reachable = i <= maxStage;
            const active = i === stage;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  disabled={!reachable}
                  aria-current={active ? "step" : undefined}
                  aria-label={`Scene ${i + 1}: ${s.label}`}
                  className={cn("group flex flex-col items-start gap-2 px-1.5 py-1 text-left transition-opacity md:px-2", !reachable && "opacity-40", reachable && !active && "opacity-70 hover:opacity-100")}
                >
                  <span className={cn("block h-px w-7 transition-all duration-700 md:w-14", active ? "bg-flag" : reachable ? "bg-fg/60" : "bg-fg/25")} />
                  <span className="eyebrow tnum !text-[0.6rem] md:!text-[0.64rem]">
                    <span className={cn(active && "text-accent-text")}>{String(i + 1).padStart(2, "0")}</span>
                    <span className="ml-2 hidden md:inline">{s.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <p className={cn("micro pointer-events-none absolute bottom-8 right-[var(--gutter)] z-10 hidden text-right transition-opacity duration-700 md:block", panelOpen && "opacity-0")}>
        3D rendering. The interior is illustrated; packaging may vary.
      </p>
    </section>
  );
}

/**
 * Which fragrance is in the box: one scrolling row of chips (there are two dozen of them, so a wrapped block would take
 * over the whole stage), with arrows and faded edges that say there is more.
 */
function PickRail({ choices, value, onPick }: { choices: ProductSummary[]; value: string; onPick: (id: string) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const sync = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 6, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 6 });
  }, []);
  useEffect(() => {
    sync();
    const el = rail.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sync, choices.length]);

  const by = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.75, behavior: "smooth" });
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = choices.findIndex((c) => c.id === value);
    const next = choices[(i + (e.key === "ArrowRight" ? 1 : choices.length - 1)) % choices.length];
    onPick(next.id);
    requestAnimationFrame(() => rail.current?.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus());
  };
  const edgeMask = `linear-gradient(to right, ${edge.start ? "#000" : "transparent"} 0, #000 2.25rem, #000 calc(100% - 2.25rem), ${edge.end ? "#000" : "transparent"} 100%)`;

  return (
    <div className="w-full max-w-[min(34rem,100%)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="eyebrow text-muted">Choose what is inside</p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => by(-1)} disabled={edge.start} aria-label="Previous fragrances" className="grid h-8 w-8 place-items-center rounded-full bg-white/80 ring-1 ring-fg/15 transition-colors hover:bg-fg hover:text-bg disabled:opacity-35 disabled:hover:bg-white/80 disabled:hover:text-fg">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => by(1)} disabled={edge.end} aria-label="More fragrances" className="grid h-8 w-8 place-items-center rounded-full bg-white/80 ring-1 ring-fg/15 transition-colors hover:bg-fg hover:text-bg disabled:opacity-35 disabled:hover:bg-white/80 disabled:hover:text-fg">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        ref={rail}
        onScroll={sync}
        onKeyDown={onKey}
        role="radiogroup"
        aria-label="Choose a fragrance to open"
        className="no-scrollbar flex gap-2 overflow-x-auto py-1"
        style={{ maskImage: edgeMask, WebkitMaskImage: edgeMask }}
        data-lenis-prevent-wheel
      >
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            data-id={c.id}
            aria-checked={c.id === value}
            tabIndex={c.id === value ? 0 : -1}
            onClick={() => onPick(c.id)}
            className="chip shrink-0"
            data-active={c.id === value}
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: c.tint }} />
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The still picture behind the film while the 3D loads, and for good where 3D is not available: the real photographs,
 * one per scene, then the bottle.
 */
function Poster({ stage, product }: { stage: number; product: ProductSummary }) {
  const { settings } = useCatalog();
  const shots = [settings.photos.boxInHands, settings.photos.boxesWide, settings.photos.vialInHands].filter((p): p is SitePhoto => !!p);
  const shown = Math.min(stage, 2);
  return (
    <div className="absolute inset-0">
      {shots.map((p, i) => (
        <Image
          key={p.src}
          src={p.src}
          alt=""
          fill
          sizes="100vw"
          className={cn("object-cover transition-opacity duration-1000", shown === i ? "opacity-30" : "opacity-0")}
          priority={i === 0}
        />
      ))}
      {stage >= 3 && (
        <div className="absolute inset-y-[14%] left-[8%] w-[40%] md:left-[18%] md:w-[24%]">
          <VialArt spec={product.vial} />
        </div>
      )}
    </div>
  );
}
