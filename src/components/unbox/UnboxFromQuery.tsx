"use client";

import { useSearchParams } from "next/navigation";
import { PRODUCT_BY_SLUG, PRODUCTS } from "@/data/catalog";
import { UnboxingExperience } from "./UnboxingExperience";

/** `/unbox?p=black-flag` opens that fragrance; anything unknown falls back to Red Flag. */
export function UnboxFromQuery() {
  const slug = useSearchParams().get("p");
  const picked = slug ? PRODUCT_BY_SLUG[slug] : undefined;
  const choices = PRODUCTS.filter((p) => p.stock > 0);
  return <UnboxingExperience key={picked?.id ?? "default"} product={picked} choices={choices} />;
}
