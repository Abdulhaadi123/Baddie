"use client";

import { useSearchParams } from "next/navigation";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { UnboxingExperience } from "./UnboxingExperience";

/** `/unbox?p=black-flag` opens that fragrance; anything unknown falls back to the shop's hero product. */
export function UnboxFromQuery() {
  const catalog = useCatalog();
  const slug = useSearchParams().get("p");
  const picked = slug ? catalog.bySlug.get(slug) : undefined;
  const choices = catalog.products.filter((p) => p.stock > 0);
  return <UnboxingExperience key={picked?.id ?? "default"} product={picked} choices={choices} />;
}
