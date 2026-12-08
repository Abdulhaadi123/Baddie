import "server-only";
import { CONCENTRATION_INFO, GENDERS, KINDS, LISTS } from "@/data/catalog/taxonomy";
import type { Reader } from "../../db/types";

/** Places a category tile can send people, offered as suggestions in the admin form. The person may still type any shop address. */
export async function categoryLinkSuggestions(db: Reader): Promise<{ href: string; label: string }[]> {
  const collections = (await db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder);
  return [
    { href: "/shop", label: "Everything in the shop" },
    ...GENDERS.map((g) => ({ href: `/shop?gender=${g.id}`, label: g.title })),
    ...CONCENTRATION_INFO.map((c) => ({ href: `/shop?conc=${c.id}`, label: c.label })),
    ...KINDS.filter((k) => k.id !== "fragrance").map((k) => ({ href: `/shop?kind=${k.id}`, label: k.label })),
    ...LISTS.map((l) => ({ href: `/shop?list=${l.id}`, label: l.title })),
    ...collections.map((c) => ({ href: `/collections/${c.id}`, label: `${c.name} collection` })),
    { href: "/unbox", label: "The unboxing story" },
  ];
}
