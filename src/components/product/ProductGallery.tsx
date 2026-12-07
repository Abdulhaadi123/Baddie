"use client";

import { useRef, useState } from "react";
import { Minus, Plus, RotateCcw, Rotate3d } from "lucide-react";
import { VIEWER_ZOOM_MAX, makeViewerState } from "@/components/three/scenes/ProductViewerScene";
import { discountPercent, type ProductImage as ProductImageData, type ProductSummary } from "@/data/catalog";
import { useQuality } from "@/hooks/useQuality";
import { cn } from "@/lib/cn";
import { ProductImage } from "./ProductImage";
import { ProductViewer } from "./ProductViewer";

type View = "3d" | "studio" | number;

function Badge({ children, tone = "line" }: { children: React.ReactNode; tone?: "line" | "flag" | "bone" }) {
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1.5 font-display text-[0.7rem] font-extrabold leading-none tracking-wide",
        tone === "flag" && "bg-flag text-white",
        tone === "bone" && "bg-fg text-bg",
        tone === "line" && "bg-white/95 text-fg shadow-paper backdrop-blur-sm"
      )}
    >
      {children}
    </span>
  );
}

/**
 * The product's picture frame: the interactive 3D model first (where the device can run it), then the studio render and
 * any real photographs. On a wide screen it stays put while the details scroll.
 */
export function ProductGallery({ product, photos, sizeT, soldOut }: { product: ProductSummary; photos: ProductImageData[]; sizeT: number; soldOut: boolean }) {
  const quality = useQuality();
  const [view, setView] = useState<View>("3d");
  const state = useRef(makeViewerState());
  const [zoom, setZoom] = useState(1);
  const has3d = quality !== "off";
  const shown: View = view === "3d" && !has3d ? "studio" : view;
  const off = discountPercent(product);

  const setZoomBoth = (z: number) => {
    const v = Math.min(VIEWER_ZOOM_MAX, Math.max(1, z));
    state.current.zoom = v;
    setZoom(v);
  };
  const reset = () => {
    state.current.resetTick++;
    setZoom(1);
  };

  const thumbs: { id: View; label: string; node: React.ReactNode }[] = [
    ...(has3d
      ? [
          {
            id: "3d" as View,
            label: "Turn it in 3D",
            node: (
              <>
                <ProductImage product={product} sizes="96px" className="opacity-55" eager />
                <span className="absolute inset-0 grid place-items-center text-fg">
                  <Rotate3d className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
                </span>
              </>
            ),
          },
        ]
      : []),
    { id: "studio" as View, label: "Studio view", node: <ProductImage product={product} sizes="96px" eager /> },
    ...photos.map((p, i) => ({
      id: i as View,
      label: `Photograph ${i + 1}`,
      node: <ProductImage product={product} image={p} fit="cover" sizes="96px" eager />,
    })),
  ];

  return (
    <div className="lg:sticky lg:top-[calc(var(--header-h)+0.75rem)] lg:self-start">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-paper ring-1 ring-fg/5 sm:rounded-[2.5rem]" style={{ background: product.wash }}>
        {shown === "3d" && <ProductViewer product={product} sizeT={sizeT} state={state} priority />}
        {shown === "studio" && <ProductImage product={product} priority sizes="(min-width: 1024px) 46vw, 100vw" />}
        {typeof shown === "number" && photos[shown] && <ProductImage product={product} image={photos[shown]} fit="cover" priority sizes="(min-width: 1024px) 46vw, 100vw" />}

        <div className="pointer-events-none absolute left-4 top-4 flex flex-col items-start gap-1.5 sm:left-5 sm:top-5">
          {product.isLimited && <Badge tone="bone">Limited edition</Badge>}
          {off > 0 && <Badge tone="flag">−{off}%</Badge>}
          {product.isNew && !product.isLimited && off === 0 && <Badge>New</Badge>}
          {soldOut && <Badge>Sold out</Badge>}
        </div>

        {shown === "3d" && (
          <>
            <p className="micro pointer-events-none absolute bottom-4 left-5 hidden rounded-full bg-white/80 px-3.5 py-2 backdrop-blur-sm sm:block">Drag to turn · Ctrl + scroll to zoom</p>
            <p className="micro pointer-events-none absolute bottom-4 left-4 rounded-full bg-white/80 px-3.5 py-2 backdrop-blur-sm sm:hidden">Drag to turn · pinch to zoom</p>
            <div className="absolute bottom-3 right-3 flex gap-1.5 sm:bottom-4 sm:right-4">
              {(
                [
                  { label: "Zoom out", icon: Minus, onClick: () => setZoomBoth(zoom - 0.3), disabled: zoom <= 1.001 },
                  { label: "Zoom in", icon: Plus, onClick: () => setZoomBoth(zoom + 0.3), disabled: zoom >= VIEWER_ZOOM_MAX - 0.001 },
                  { label: "Reset the view", icon: RotateCcw, onClick: reset, disabled: false },
                ] as const
              ).map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={b.onClick}
                  disabled={b.disabled}
                  aria-label={b.label}
                  className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-fg shadow-paper backdrop-blur-sm transition-colors hover:bg-fg hover:text-bg disabled:opacity-40 disabled:hover:bg-white/90 disabled:hover:text-fg"
                >
                  <b.icon className="h-4 w-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {thumbs.length > 1 && (
        <ul className="no-scrollbar -mx-[var(--gutter)] mt-4 flex gap-3 overflow-x-auto px-[var(--gutter)] pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" aria-label="Views of this fragrance" data-lenis-prevent-wheel>
          {thumbs.map((t) => {
            const active = shown === t.id;
            return (
              <li key={String(t.id)} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setView(t.id)}
                  aria-pressed={active}
                  aria-label={t.label}
                  className={cn("relative block h-20 w-16 overflow-hidden rounded-2xl ring-1 transition-all duration-300 sm:h-24 sm:w-[4.75rem]", active ? "ring-2 ring-fg" : "ring-fg/15 hover:ring-fg/50")}
                  style={{ background: product.wash }}
                >
                  {t.node}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
