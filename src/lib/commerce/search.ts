import { FAMILIES, MOODS, type ProductSummary } from "@/data/catalog";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

interface Indexed {
  p: ProductSummary;
  name: string;
  notes: string;
  haystack: string;
}

let cache: { key: ProductSummary[]; index: Indexed[] } | null = null;

function indexFor(products: ProductSummary[]): Indexed[] {
  if (cache && cache.key === products) return cache.index;
  const index = products.map((p) => {
    const notes = norm([...p.notes.top, ...p.notes.heart, ...p.notes.base].join(" "));
    return {
      p,
      name: norm(p.name),
      notes,
      haystack: norm(
        [
          p.name,
          p.tagline,
          p.concentration,
          ...p.families.map((f) => FAMILIES.find((x) => x.id === f)?.name ?? ""),
          ...p.moods.map((m) => MOODS.find((x) => x.id === m)?.label ?? ""),
          p.isLimited ? "limited edition" : "",
          p.salePrice ? "sale offer" : "",
        ].join(" ")
      ),
    };
  });
  cache = { key: products, index };
  return index;
}

/** Ranked product search: name beats scent notes, which beat families, moods and taglines. */
export function searchProducts(products: ProductSummary[], query: string, limit = 24): ProductSummary[] {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(" ");
  const scored: { p: ProductSummary; s: number }[] = [];
  for (const { p, name, notes, haystack } of indexFor(products)) {
    let s = 0;
    if (name.startsWith(q)) s += 12;
    else if (name.includes(q)) s += 8;
    let all = true;
    for (const t of tokens) {
      if (name.split(" ").some((w) => w.startsWith(t))) s += 3;
      else if (notes.split(" ").some((w) => w.startsWith(t))) s += 2.5;
      else if (haystack.includes(t)) s += 1;
      else all = false;
    }
    if (!all) continue;
    s += p.popularity / 100;
    scored.push({ p, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.p);
}

/** Scent families whose name or description matches, for the search overlay's quick links. */
export function searchFamilies(query: string, limit = 4) {
  const q = norm(query);
  if (!q) return [];
  return FAMILIES.filter((f) => norm(f.name).includes(q) || norm(f.blurb).includes(q)).slice(0, limit);
}

/** The scent notes that match a query, so the overlay can say "Saffron appears in 1 fragrance". */
export function matchingNotes(products: ProductSummary[], query: string, limit = 5): { note: string; count: number }[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const counts = new Map<string, number>();
  for (const p of products) {
    for (const n of new Set([...p.notes.top, ...p.notes.heart, ...p.notes.base])) {
      if (norm(n).includes(q)) counts.set(n, (counts.get(n) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([note, count]) => ({ note, count })).sort((a, b) => b.count - a.count).slice(0, limit);
}
