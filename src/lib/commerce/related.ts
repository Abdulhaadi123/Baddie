import { PRODUCTS, type ProductSummary } from "@/data/catalog";

const allNotes = (p: ProductSummary) => new Set([...p.notes.top, ...p.notes.heart, ...p.notes.base]);

/** Fragrances that go with this one: shared family first, then mood, then shared notes; best loved first. */
export function relatedProducts(product: ProductSummary, limit = 4, pool: ProductSummary[] = PRODUCTS): ProductSummary[] {
  const mine = allNotes(product);
  const score = (p: ProductSummary) => {
    if (p.id === product.id) return -1;
    let s = p.popularity / 100;
    if (p.families[0] === product.families[0]) s += 4;
    s += p.families.filter((f) => product.families.includes(f)).length * 2.5;
    s += p.moods.filter((m) => product.moods.includes(m)).length * 1.5;
    s += [...allNotes(p)].filter((n) => mine.has(n)).length * 0.8;
    if (p.stock <= 0) s -= 5;
    return s;
  };
  return pool
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.p);
}
