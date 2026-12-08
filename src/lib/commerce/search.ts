import { FAMILIES, KINDS, MOODS, type ProductSummary } from "@/data/catalog";

// accents are dropped rather than turned into a break, so "creme" finds "Crème Brûlée"
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const wordsOf = (s: string) => norm(s).split(" ").filter(Boolean);

interface Indexed {
  /** the whole name, normalised, for "starts with what was typed" */
  name: string;
  nameWords: string[];
  noteWords: string[];
  /** every word a shopper might type to find the product: name, scent notes, families, moods, gender, format, tagline... */
  words: string[];
}

const index = new WeakMap<ProductSummary, Indexed>();

function indexOf(p: ProductSummary): Indexed {
  let found = index.get(p);
  if (!found) {
    const nameWords = wordsOf(p.name);
    const noteWords = wordsOf([...p.notes.top, ...p.notes.heart, ...p.notes.base].join(" "));
    const rest = wordsOf(
      [
        p.tagline,
        p.concentration,
        p.gender,
        p.format,
        KINDS.find((k) => k.id === p.kind)?.label ?? "",
        ...p.families.map((f) => FAMILIES.find((x) => x.id === f)?.name ?? ""),
        ...p.moods.map((m) => MOODS.find((x) => x.id === m)?.label ?? ""),
        p.isLimited ? "limited edition" : "",
        p.salePrice ? "sale offer" : "",
      ].join(" ")
    );
    found = { name: norm(p.name), nameWords, noteWords, words: [...nameWords, ...noteWords, ...rest] };
    index.set(p, found);
  }
  return found;
}

const startsAWord = (words: string[], token: string) => words.some((w) => w.startsWith(token));

/**
 * Does every word typed match the start of a word of the product (its name, scent notes, families, moods, gender,
 * format, concentration or tagline)? The search overlay and the shop page's search both use this, so "See all
 * results", a popular search and a "Notes of saffron" link always land on the fragrances they promised. Matching the
 * start of a word keeps "men" from finding "women".
 */
export function matchesQuery(p: ProductSummary, query: string): boolean {
  const q = norm(query);
  if (!q) return true;
  const { words } = indexOf(p);
  return q.split(" ").every((t) => startsAWord(words, t));
}

/** Ranked product search: name beats scent notes, which beat families, moods and taglines. */
export function searchProducts(products: ProductSummary[], query: string, limit = 24): ProductSummary[] {
  const q = norm(query);
  if (!q) return [];
  const tokens = q.split(" ");
  const scored: { p: ProductSummary; s: number }[] = [];
  for (const p of products) {
    const { name, nameWords, noteWords, words } = indexOf(p);
    let s = 0;
    if (name.startsWith(q)) s += 12;
    else if (name.includes(q)) s += 8;
    let all = true;
    for (const t of tokens) {
      if (startsAWord(nameWords, t)) s += 3;
      else if (startsAWord(noteWords, t)) s += 2.5;
      else if (startsAWord(words, t)) s += 1;
      else {
        all = false;
        break;
      }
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
