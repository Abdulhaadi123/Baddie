"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { ProductImage as ProductImageData, ProductSummary } from "@/data/catalog";
import { cn } from "@/lib/cn";
import { VialArt } from "./VialArt";

interface Props {
  product: Pick<ProductSummary, "name" | "image" | "vial">;
  /** override the image (e.g. a gallery photograph) */
  image?: ProductImageData;
  sizes?: string;
  /** the picture the page is waiting on: loads right away at high fetch priority */
  priority?: boolean;
  className?: string;
  /** how the picture sits in its frame; renders sit on a plain stage so "contain" is the default */
  fit?: "contain" | "cover";
  /** load right away (small thumbnails that are on screen from the start) */
  eager?: boolean;
}

/**
 * The picture of a fragrance: its studio render, or (if there is none yet, or the file is missing) a vector drawing from
 * the same spec. A product added in the admin panel starts without a picture, so an empty `src` is normal, not an error.
 * The parent supplies the frame; this fills it.
 */
export function ProductImage({ product, image, sizes = "(min-width: 1024px) 28vw, 70vw", priority, className, fit = "contain", eager }: Props) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const img = image ?? product.image;

  // An image that already failed before React hydrated never fires onError, so look at it directly.
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed || !img?.src) return <VialArt spec={product.vial} className={cn("absolute inset-0", className)} />;
  return (
    <Image
      ref={ref}
      src={img.src}
      alt={img.alt}
      fill
      sizes={sizes}
      loading={eager || priority ? "eager" : undefined}
      fetchPriority={priority ? "high" : undefined}
      quality={85}
      onError={() => setFailed(true)}
      className={cn(fit === "contain" ? "object-contain" : "object-cover", className)}
    />
  );
}
