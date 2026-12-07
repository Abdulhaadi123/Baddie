"use client";

import { LazyScene } from "@/components/three/LazyScene";
import type { ViewerState } from "@/components/three/scenes/ProductViewerScene";
import type { ProductSummary } from "@/data/catalog";
import { ProductImage } from "./ProductImage";

const loadScene = () => import("@/components/three/scenes/ProductViewerScene");

/**
 * The interactive 3D model of a fragrance. The studio render sits underneath until the canvas has its first frame (and
 * for good where 3D is not available), so the frame is never empty and nothing shifts when the model arrives.
 */
export function ProductViewer({ product, sizeT, state, priority }: { product: ProductSummary; sizeT: number; state: { current: ViewerState }; priority?: boolean }) {
  return (
    <LazyScene
      className="absolute inset-0"
      load={loadScene}
      sceneProps={{ spec: product.vial, wash: product.wash, sizeT, state }}
      nearMargin="40%"
      fallback={
        <div className="absolute inset-0">
          <ProductImage product={product} priority={priority} sizes="(min-width: 1024px) 46vw, 100vw" />
        </div>
      }
    />
  );
}
