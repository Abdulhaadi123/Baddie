import { beforeAll, describe, expect, it } from "vitest";
import { GENDERS, CONCENTRATION_INFO, FAMILIES, KINDS, LISTS, MOODS, PRICE_BUCKETS, type ProductSummary } from "@/data/catalog";
import { POPULAR_SEARCHES } from "@/data/nav";
import { EMPTY_FILTERS, SORTS, activeFilterCount, applyFilters, effectivePrice, facetCounts, filterProducts, parseFilters, serializeFilters, sortProducts, type ShopFilters } from "@/lib/commerce/filters";
import { newestFirst, previewFor, topForGender, topForLine } from "@/lib/commerce/picks";
import { relatedProducts } from "@/lib/commerce/related";
import { matchesQuery, matchingNotes, searchFamilies, searchProducts } from "@/lib/commerce/search";
import { loadCatalog } from "@/server/services/catalog";
import { createTestContext } from "../helpers";

let counter = 0;
/** A product with sensible defaults; each test says only what it cares about. */
function product(over: Partial<ProductSummary> = {}): ProductSummary {
  const id = over.id ?? `p${++counter}`;
  return {
    id,
    slug: id,
    name: id,
    tagline: "",
    kind: "fragrance",
    gender: "unisex",
    line: "flag",
    format: "Roll-on",
    families: ["amber"],
    moods: ["magnetic"],
    concentration: "Extrait de Parfum",
    intensity: 3,
    longevity: "8 hours",
    sillage: "Moderate",
    notes: { top: [], heart: [], base: [] },
    price: 3000,
    stock: 10,
    popularity: 50,
    createdAt: "2026-01-01T00:00:00.000Z",
    isNew: false,
    isBestseller: false,
    isTrending: false,
    isLimited: false,
    tint: "#bb0000",
    wash: "#ffeeee",
    accent: "#000000",
    image: { src: "/p.png", alt: id, w: 100, h: 100 },
    vial: {} as ProductSummary["vial"],
    collections: [],
    ...over,
  };
}

const ids = (list: ProductSummary[]) => list.map((p) => p.id);
const collections = [{ id: "night-out" }, { id: "gifting" }];
const parse = (qs: string) => parseFilters(new URLSearchParams(qs), collections);
const only = (change: Partial<ShopFilters>): ShopFilters => ({ ...EMPTY_FILTERS, ...change });

/* Four products that differ in every way a filter looks at. Effective prices: a 2,500, b 4,500 (on sale), c 9,000, s 9,000 (on sale). */
const A = product({
  id: "a", name: "Alpha Rush", tagline: "Loud citrus", gender: "women", concentration: "Extrait de Parfum", families: ["citrus", "fresh"], moods: ["electric"],
  notes: { top: ["Bergamot"], heart: ["Neroli"], base: ["Musk"] }, price: 2500, popularity: 90, intensity: 2, createdAt: "2026-03-01T00:00:00.000Z", isBestseller: true, collections: ["night-out"],
});
const B = product({
  id: "b", name: "Bravo Smoke", tagline: "Slow burn", gender: "men", concentration: "Eau de Parfum", families: ["woody"], moods: ["fearless", "magnetic"],
  notes: { top: ["Black Pepper"], heart: ["Birch Tar"], base: ["Musk", "Vetiver"] }, price: 6000, salePrice: 4500, popularity: 70, intensity: 5, createdAt: "2026-05-01T00:00:00.000Z", isNew: true, isLimited: true, stock: 0,
});
const C = product({
  id: "c", name: "Charlie Silk", tagline: "Soft landing", gender: "unisex", concentration: "Eau de Toilette", families: ["floral", "amber"], moods: ["soft-power"],
  notes: { top: ["Pear"], heart: ["Iris"], base: ["Amber"] }, price: 9000, popularity: 80, intensity: 4, createdAt: "2026-01-15T00:00:00.000Z", isTrending: true, collections: ["night-out", "gifting"], line: "toilette", format: "Spray",
});
const S = product({
  id: "s", name: "Delta Duo", tagline: "Two for the road", kind: "gift-set", gender: "unisex", families: ["gourmand"], moods: ["playful"], price: 12000, salePrice: 9000, popularity: 60, intensity: 3,
  createdAt: "2026-02-01T00:00:00.000Z", collections: ["gifting"], line: "set", format: "Set",
});
const ALL = [A, B, C, S];

describe("shop filters in the address bar", () => {
  it("reads every filter, in any order", () => {
    expect(parse("sort=price-asc&gender=women,men&conc=extrait&kind=gift-set&list=best&family=amber,woody&mood=magnetic&collection=night-out&min=1000&max=5000&stock=1&sale=1&limited=1&q=red")).toEqual({
      q: "red", genders: ["women", "men"], concs: ["extrait"], kinds: ["gift-set"], list: "best", families: ["amber", "woody"], moods: ["magnetic"],
      collection: "night-out", priceMin: 1000, priceMax: 5000, inStock: true, onSale: true, limited: true, sort: "price-asc",
    });
  });

  it("starts from the empty filters when the address has none", () => {
    expect(parse("")).toEqual(EMPTY_FILTERS);
  });

  it("drops anything it does not know instead of failing", () => {
    const messy = parse("gender=women,alien,,men&conc=nope&kind=x&list=hot&family=amber,zzz&mood=??&collection=nowhere&sort=random&min=abc&max=Infinity&stock=yes&sale=true&limited=0");
    expect(messy).toEqual({ ...EMPTY_FILTERS, genders: ["women", "men"], families: ["amber"] });
  });

  it("keeps a search to 80 characters and reads zero as a real price", () => {
    expect(parse(`q=${"a".repeat(200)}`).q).toHaveLength(80);
    expect(parse("min=0&max=0")).toMatchObject({ priceMin: 0, priceMax: 0 });
    expect(parse("min=&max=")).toMatchObject({ priceMin: undefined, priceMax: undefined });
  });

  it("writes filters back to an address and reads them again unchanged", () => {
    const f = parse("q=red flag&gender=women,men&conc=edp&sort=newest&min=0&max=7999&stock=1&collection=gifting&list=new");
    const qs = serializeFilters(f);
    expect(parse(qs)).toEqual(f);
    expect(serializeFilters(parse(qs))).toBe(qs);
  });

  it("leaves out whatever is at its default", () => {
    expect(serializeFilters(EMPTY_FILTERS)).toBe("");
    expect(serializeFilters(only({ sort: "popular" }))).toBe("sort=popular");
    expect(serializeFilters(only({ priceMin: 0 }))).toBe("min=0");
  });

  it("counts what is switched on, with a price range counting once", () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount(only({ q: "red", sort: "popular" }))).toBe(0);
    expect(activeFilterCount(only({ genders: ["women", "men"], concs: ["edp"], list: "best", priceMin: 0, inStock: true }))).toBe(6);
    expect(activeFilterCount(only({ priceMin: 1000, priceMax: 5000, collection: "gifting", onSale: true, limited: true, kinds: ["gift-set"], families: ["amber"], moods: ["playful"] }))).toBe(7);
  });
});

describe("filtering products", () => {
  it("keeps everything when nothing is chosen", () => {
    expect(ids(filterProducts(ALL, EMPTY_FILTERS))).toEqual(["a", "b", "c", "s"]);
  });

  it("matches any of the chosen values within a group", () => {
    expect(ids(filterProducts(ALL, only({ genders: ["women", "men"] })))).toEqual(["a", "b"]);
    expect(ids(filterProducts(ALL, only({ concs: ["edp", "edt"] })))).toEqual(["b", "c"]);
    expect(ids(filterProducts(ALL, only({ concs: ["extrait"] })))).toEqual(["a", "s"]);
    expect(ids(filterProducts(ALL, only({ families: ["fresh", "woody"] })))).toEqual(["a", "b"]);
    expect(ids(filterProducts(ALL, only({ families: ["amber"] })))).toEqual(["c"]);
    expect(ids(filterProducts(ALL, only({ moods: ["electric", "playful"] })))).toEqual(["a", "s"]);
    expect(ids(filterProducts(ALL, only({ moods: ["magnetic"] })))).toEqual(["b"]);
    expect(ids(filterProducts(ALL, only({ kinds: ["gift-set"] })))).toEqual(["s"]);
  });

  it("needs every group to agree", () => {
    expect(ids(filterProducts(ALL, only({ genders: ["women", "men"], inStock: true })))).toEqual(["a"]);
    expect(ids(filterProducts(ALL, only({ genders: ["men"], onSale: true, limited: true })))).toEqual(["b"]);
    expect(ids(filterProducts(ALL, only({ genders: ["women"], onSale: true })))).toEqual([]);
  });

  it("follows the rolling lists, collections and the switches", () => {
    expect(ids(filterProducts(ALL, only({ list: "best" })))).toEqual(["a"]);
    expect(ids(filterProducts(ALL, only({ list: "new" })))).toEqual(["b"]);
    expect(ids(filterProducts(ALL, only({ list: "trending" })))).toEqual(["c"]);
    expect(ids(filterProducts(ALL, only({ collection: "night-out" })))).toEqual(["a", "c"]);
    expect(ids(filterProducts(ALL, only({ collection: "gifting" })))).toEqual(["c", "s"]);
    expect(ids(filterProducts(ALL, only({ inStock: true })))).toEqual(["a", "c", "s"]);
    expect(ids(filterProducts(ALL, only({ onSale: true })))).toEqual(["b", "s"]);
    expect(ids(filterProducts(ALL, only({ limited: true })))).toEqual(["b"]);
  });

  it("prices by what the customer pays, edges included", () => {
    expect(effectivePrice(A)).toBe(2500);
    expect(effectivePrice(B)).toBe(4500);
    expect(ids(filterProducts(ALL, only({ priceMin: 4500 })))).toEqual(["b", "c", "s"]);
    expect(ids(filterProducts(ALL, only({ priceMax: 4500 })))).toEqual(["a", "b"]);
    expect(ids(filterProducts(ALL, only({ priceMin: 3000, priceMax: 8999 })))).toEqual(["b"]);
    expect(ids(filterProducts(ALL, only({ priceMin: 9000, priceMax: 9000 })))).toEqual(["c", "s"]);
    expect(ids(filterProducts(ALL, only({ priceMin: 20000 })))).toEqual([]);
  });

  it("searches by the start of a word in the name, scent notes, families, moods, gender, format, concentration and tagline", () => {
    const find = (q: string) => ids(filterProducts(ALL, only({ q })));
    expect(find("smoke")).toEqual(["b"]);
    expect(find("bravo smoke")).toEqual(["b"]);
    expect(find("ch")).toEqual(["c"]);
    expect(find("vetiver")).toEqual(["b"]); // a note
    expect(find("bergamot")).toEqual(["a"]);
    expect(find("birch pepper")).toEqual(["b"]); // two notes of one fragrance
    expect(find("amber")).toEqual(["c"]); // a note and a family
    expect(find("musk")).toEqual(["a", "b", "c"]); // two notes and a family ("Floral & Musk")
    expect(find("electric")).toEqual(["a"]); // a mood
    expect(find("loud")).toEqual(["a"]); // a tagline
    expect(find("women")).toEqual(["a"]);
    expect(find("unisex")).toEqual(["c", "s"]);
    expect(find("roll-on")).toEqual(["a", "b"]); // a format
    expect(find("extrait")).toEqual(["a", "s"]); // a concentration
    expect(find("eau de parfum")).toEqual(["b"]);
    expect(find("gift")).toEqual(["s"]); // a kind
    expect(find("limited")).toEqual(["b"]);
    expect(find("sale")).toEqual(["b", "s"]);
  });

  it("does not let 'men' find 'women', nor a letter from the middle of a word find the word", () => {
    expect(ids(filterProducts(ALL, only({ q: "men" })))).toEqual(["b"]);
    expect(ids(filterProducts(ALL, only({ q: "lie" })))).toEqual([]);
    expect(ids(filterProducts(ALL, only({ q: "ushed" })))).toEqual([]);
  });

  it("ignores case, extra spaces and punctuation, wants every word, and shows all for a blank search", () => {
    const find = (q: string) => ids(filterProducts(ALL, only({ q })));
    expect(find("  LOUD    Citrus ")).toEqual(["a"]);
    expect(find("Alpha-Rush!")).toEqual(["a"]);
    expect(find("silk citrus")).toEqual([]);
    expect(find("zzz")).toEqual([]);
    expect(find("")).toHaveLength(4);
    expect(find("   ")).toHaveLength(4);
  });
});

describe("sorting products", () => {
  const order = (sort: ShopFilters["sort"]) => ids(sortProducts(ALL, sort));

  it("orders by love, newness, boldness and price", () => {
    expect(order("popular")).toEqual(["a", "c", "b", "s"]);
    expect(order("newest")).toEqual(["b", "a", "s", "c"]);
    expect(order("intensity")).toEqual(["b", "c", "s", "a"]);
    expect(order("price-asc")).toEqual(["a", "b", "c", "s"]);
    expect(order("price-desc")).toEqual(["c", "s", "b", "a"]);
  });

  it("puts the biggest saving first, then the more loved", () => {
    expect(order("discount")).toEqual(["b", "s", "a", "c"]);
  });

  it("breaks ties in boldness by love", () => {
    const calm = product({ id: "calm", intensity: 3, popularity: 40 });
    const loved = product({ id: "loved", intensity: 3, popularity: 80 });
    const bold = product({ id: "bold", intensity: 5, popularity: 10 });
    expect(ids(sortProducts([calm, loved, bold], "intensity"))).toEqual(["bold", "loved", "calm"]);
  });

  it("features the hero and best sellers, and sends sold-out products to the end", () => {
    const plain = product({ id: "plain", popularity: 60 });
    const hero = product({ id: "red-flag", popularity: 30 });
    const soldOut = product({ id: "sold-out", popularity: 95, stock: 0 });
    expect(ids(sortProducts([plain, soldOut, hero], "featured"))).toEqual(["red-flag", "plain", "sold-out"]);
    expect(ids(sortProducts(ALL, "featured"))).toEqual(["a", "c", "s", "b"]);
  });

  it("never changes the list it is given, and every offered sort keeps every product", () => {
    const before = ids(ALL);
    for (const { id } of SORTS) expect(ids(sortProducts(ALL, id)).sort(), id).toEqual([...before].sort());
    expect(ids(ALL)).toEqual(before);
  });

  it("filters first and sorts what is left", () => {
    expect(ids(applyFilters(ALL, only({ genders: ["unisex"], sort: "price-desc" })))).toEqual(["c", "s"]);
    expect(ids(applyFilters(ALL, only({ q: "musk", sort: "newest" })))).toEqual(["b", "a", "c"]);
  });
});

describe("counts beside each filter option", () => {
  it("counts each group as if its own choice were not made, so every option stays clickable", () => {
    const counts = facetCounts(ALL, only({ genders: ["women"], concs: ["extrait"] }), collections);
    expect(counts.genders).toEqual({ women: 1, men: 0, unisex: 1 }); // extrait only: a (women) and s (unisex)
    expect(counts.concs).toEqual({ extrait: 1, edp: 0, edt: 0 }); // women only: a
    expect(counts.kinds).toEqual({ fragrance: 1, "gift-set": 0, "discovery-set": 0 });
    expect(counts.lists).toEqual({ best: 1, new: 0, trending: 0 });
    expect(counts.collections).toEqual({ "night-out": 1, gifting: 0 });
    expect(counts.price).toEqual({ u4: 1, "4-8": 0, "8-15": 0, o15: 0 });
    expect(counts).toMatchObject({ inStock: 1, onSale: 0, limited: 0 });
  });

  it("counts price buckets by what the customer pays", () => {
    expect(facetCounts(ALL, EMPTY_FILTERS, collections).price).toEqual({ u4: 1, "4-8": 1, "8-15": 2, o15: 0 });
  });

  describe("on the sample catalogue", () => {
    let products: ProductSummary[];
    let shelves: { id: string }[];
    beforeAll(async () => {
      const t = await createTestContext({ seed: true });
      const catalog = await loadCatalog(t.ctx.db);
      products = catalog.products;
      shelves = catalog.collections;
    });

    // the number beside an option must equal what you would see after choosing it, whatever else is already chosen
    const BASES: [string, ShopFilters][] = [
      ["nothing chosen", EMPTY_FILTERS],
      ["women, in stock", only({ genders: ["women"], inStock: true })],
      ["amber family, under 8,000", only({ families: ["amber"], priceMax: 7999 })],
      ["a search for musk", only({ q: "musk" })],
      ["extrait, on sale", only({ concs: ["extrait"], onSale: true })],
    ];

    it.each(BASES)("the number beside each option is what choosing it shows: %s", (_name, base) => {
      const counts = facetCounts(products, base, shelves);
      const shown = (change: Partial<ShopFilters>) => filterProducts(products, { ...base, ...change }).length;
      for (const g of GENDERS) expect(counts.genders[g.id], `gender ${g.id}`).toBe(shown({ genders: [g.id] }));
      for (const c of CONCENTRATION_INFO) expect(counts.concs[c.id], `conc ${c.id}`).toBe(shown({ concs: [c.id] }));
      for (const k of KINDS) expect(counts.kinds[k.id], `kind ${k.id}`).toBe(shown({ kinds: [k.id] }));
      for (const l of LISTS) expect(counts.lists[l.id], `list ${l.id}`).toBe(shown({ list: l.id }));
      for (const f of FAMILIES) expect(counts.families[f.id], `family ${f.id}`).toBe(shown({ families: [f.id] }));
      for (const m of MOODS) expect(counts.moods[m.id], `mood ${m.id}`).toBe(shown({ moods: [m.id] }));
      for (const c of shelves) expect(counts.collections[c.id], `collection ${c.id}`).toBe(shown({ collection: c.id }));
      for (const b of PRICE_BUCKETS) expect(counts.price[b.id], `price ${b.id}`).toBe(shown({ priceMin: b.min, priceMax: b.max }));
      expect(counts.inStock).toBe(shown({ inStock: true }));
      expect(counts.onSale).toBe(shown({ onSale: true }));
      expect(counts.limited).toBe(shown({ limited: true }));
    });
  });
});

describe("search", () => {
  const velvet = product({ id: "velvet", name: "Velvet Crown", popularity: 50 });
  const crown = product({ id: "crown", name: "Crown Jewel", popularity: 50 });
  const moss = product({ id: "moss", name: "Quiet Hour", notes: { top: [], heart: ["Velvet Moss"], base: [] }, popularity: 50 });

  it("ranks a name that starts with the search, then one that contains it, then scent notes", () => {
    expect(ids(searchProducts([moss, crown, velvet], "velvet"))).toEqual(["velvet", "moss"]);
    expect(ids(searchProducts([velvet, crown], "crown"))).toEqual(["crown", "velvet"]);
  });

  it("wants every word to match somewhere, and lets the words match different parts of a product", () => {
    expect(ids(searchProducts([velvet, moss, crown], "velvet moss"))).toEqual(["moss"]);
    expect(ids(searchProducts([velvet, moss, crown], "crown jewel"))).toEqual(["crown"]);
    expect(searchProducts([velvet, moss, crown], "velvet nothing")).toEqual([]);
  });

  it("uses popularity to order products that match equally well", () => {
    const loved = product({ id: "loved", name: "Aaa", notes: { top: ["Oud"], heart: [], base: [] }, popularity: 90 });
    const quiet = product({ id: "quiet", name: "Bbb", notes: { top: ["Oud"], heart: [], base: [] }, popularity: 10 });
    expect(ids(searchProducts([quiet, loved], "oud"))).toEqual(["loved", "quiet"]);
  });

  it("returns nothing for an empty or symbol-only search, and respects the limit", () => {
    expect(searchProducts(ALL, "")).toEqual([]);
    expect(searchProducts(ALL, "   ")).toEqual([]);
    expect(searchProducts(ALL, "?!")).toEqual([]);
    expect(searchProducts(ALL, "musk", 2)).toHaveLength(2);
    const many = Array.from({ length: 40 }, (_, i) => product({ id: `m${i}`, name: `Musk ${i}` }));
    expect(searchProducts(many, "musk")).toHaveLength(24);
  });

  it("ignores accents and case, in what is typed and in what is stored", () => {
    const brulee = product({ id: "brulee", name: "Sweet Trouble", notes: { top: [], heart: ["Crème Brûlée"], base: [] } });
    for (const q of ["creme brulee", "crème brûlée", "CREME", "Brûlée", "brulee"]) expect(ids(searchProducts([brulee], q)), q).toEqual(["brulee"]);
    expect(ids(searchProducts([product({ id: "cafe", name: "Café Noir" })], "cafe noir"))).toEqual(["cafe"]);
  });

  it("follows a changed catalogue: new product objects are searched afresh", () => {
    const before = [product({ id: "one", name: "Saffron Dust" })];
    expect(ids(searchProducts(before, "saffron"))).toEqual(["one"]);
    const after = [product({ id: "two", name: "Saffron Night" }), product({ id: "three", name: "Plain" })];
    expect(ids(searchProducts(after, "saffron"))).toEqual(["two"]);
    expect(ids(searchProducts(before, "saffron"))).toEqual(["one"]);
  });

  it("matchesQuery agrees with the search results", () => {
    for (const q of ["velvet", "crown", "velvet moss", "nothing", "", "q"]) {
      const listed = new Set(ids(searchProducts([velvet, crown, moss], q, 100)));
      for (const p of [velvet, crown, moss]) expect(matchesQuery(p, q) && !!q, `${q} / ${p.id}`).toBe(listed.has(p.id));
    }
  });

  it("suggests scent families by name or description", () => {
    expect(searchFamilies("amber").map((f) => f.id)).toEqual(["amber"]);
    expect(searchFamilies("dessert").map((f) => f.id)).toEqual(["gourmand"]);
    expect(searchFamilies("")).toEqual([]);
    expect(searchFamilies("zzzz")).toEqual([]);
    expect(searchFamilies("e", 2)).toHaveLength(2);
  });

  it("lists the scent notes that match, counting each fragrance once and the most common first", () => {
    const twice = product({ id: "twice", notes: { top: ["Musk"], heart: [], base: ["Musk", "Amber"] } });
    expect(matchingNotes([A, B, twice], "musk")).toEqual([{ note: "Musk", count: 3 }]);
    expect(matchingNotes([A, B, twice], "m")).toEqual([]); // one letter is too little
    const found = matchingNotes([A, B, C, twice], "er"); // Bergamot, Neroli, Black Pepper, Vetiver, and Amber twice
    expect(found.map((n) => n.note).sort()).toEqual(["Amber", "Bergamot", "Black Pepper", "Neroli", "Vetiver"]);
    expect(found[0]).toEqual({ note: "Amber", count: 2 });
    expect(matchingNotes([A, B, C, twice], "er", 1)).toEqual([{ note: "Amber", count: 2 }]);
    expect(matchingNotes([A], "   ")).toEqual([]);
  });

  describe("on the sample catalogue", () => {
    let products: ProductSummary[];
    beforeAll(async () => {
      const t = await createTestContext({ seed: true });
      products = (await loadCatalog(t.ctx.db)).products;
    });

    it("every popular search in the header finds fragrances on the shop page", () => {
      expect(POPULAR_SEARCHES.length).toBeGreaterThan(0);
      for (const term of POPULAR_SEARCHES) expect(filterProducts(products, only({ q: term })).length, term).toBeGreaterThan(0);
    });

    it("every 'Notes of ...' suggestion leads to a shop page that shows at least the fragrances it promised", () => {
      const notes = new Set(products.flatMap((p) => [...p.notes.top, ...p.notes.heart, ...p.notes.base]));
      expect(notes.size).toBeGreaterThan(30);
      for (const note of notes) {
        const promised = matchingNotes(products, note, 100).find((n) => n.note === note)?.count ?? 0;
        expect(promised, note).toBeGreaterThan(0);
        expect(filterProducts(products, only({ q: note })).length, note).toBeGreaterThanOrEqual(promised);
      }
    });

    it("'See all results' shows exactly the fragrances the search overlay lists", () => {
      for (const term of ["vanilla", "amber", "black", "rose", "oud", "red", "velvet", "musk", "women", "roll-on", "gift", "smoky", "crown"]) {
        const overlay = new Set(ids(searchProducts(products, term, 1000)));
        const shop = new Set(ids(filterProducts(products, only({ q: term }))));
        expect([...shop].sort(), term).toEqual([...overlay].sort());
      }
    });

    it("finds a fragrance by its own name, by a few letters of it, and by one of its scent notes", () => {
      for (const p of products.filter((x) => x.kind === "fragrance")) {
        expect(ids(searchProducts(products, p.name, 5)), p.name).toContain(p.id);
        expect(ids(searchProducts(products, p.name.slice(0, 4), 50)), p.name.slice(0, 4)).toContain(p.id);
        const note = p.notes.base[0];
        if (note) expect(ids(searchProducts(products, note, 100)), `${p.name} / ${note}`).toContain(p.id);
      }
    });

    it("does not mix up the genders", () => {
      const men = filterProducts(products, only({ q: "men" }));
      expect(men.length).toBeGreaterThan(0);
      expect(men.every((p) => p.gender === "men" || /\bmen/i.test(`${p.name} ${p.tagline}`))).toBe(true);
      const women = filterProducts(products, only({ q: "women" }));
      expect(women.length).toBeGreaterThan(0);
      expect(women.every((p) => p.gender === "women")).toBe(true);
    });
  });
});

describe("which product a tile shows", () => {
  const w1 = product({ id: "w1", gender: "women", popularity: 50 });
  const w2 = product({ id: "w2", gender: "women", popularity: 90, stock: 0 });
  const w3 = product({ id: "w3", gender: "women", popularity: 70, isBestseller: true, isNew: true, createdAt: "2026-06-01T00:00:00.000Z" });
  const m1 = product({ id: "m1", gender: "men", popularity: 99, isBestseller: true, line: "luxury" });
  const set = product({ id: "set", kind: "gift-set", gender: "women", popularity: 100, line: "set" });
  const fragrances = [w1, w2, w3, m1, set];

  it("picks the most loved fragrance in stock for a gender, and never a set", () => {
    expect(topForGender(fragrances, "women")?.id).toBe("w3");
    expect(topForGender(fragrances, "men")?.id).toBe("m1");
  });

  it("falls back to any gender in stock, then to anything, then to nothing", () => {
    expect(topForGender([w2, m1], "women")?.id).toBe("m1");
    expect(topForGender([w2], "men")?.id).toBe("w2");
    expect(topForGender([set], "women")).toBeUndefined();
    expect(topForGender([], "women")).toBeUndefined();
  });

  it("settles a tie by name", () => {
    expect(topForGender([product({ id: "z", name: "Zed", gender: "men" }), product({ id: "x", name: "Abe", gender: "men" })], "men")?.id).toBe("x");
  });

  it("picks the best fragrance of a line, preferring one in stock", () => {
    const f1 = product({ id: "f1", line: "flag", popularity: 60, stock: 0 });
    const f2 = product({ id: "f2", line: "flag", popularity: 40, stock: 3 });
    const l1 = product({ id: "l1", line: "luxury", popularity: 90 });
    expect(topForLine([f1, f2, l1], "flag")?.id).toBe("f2");
    expect(topForLine([f1, l1], "flag")?.id).toBe("f1");
    expect(topForLine([f1, f2], "luxury")).toBeUndefined();
  });

  it("lists new arrivals first, then the rest newest first, without sets", () => {
    const n1 = product({ id: "n1", isNew: false, createdAt: "2026-06-01T00:00:00.000Z" });
    const n2 = product({ id: "n2", isNew: true, createdAt: "2026-01-01T00:00:00.000Z" });
    const n3 = product({ id: "n3", isNew: true, createdAt: "2026-03-01T00:00:00.000Z" });
    const box = product({ id: "box", kind: "gift-set", isNew: true, createdAt: "2026-12-01T00:00:00.000Z" });
    expect(ids(newestFirst([n1, n2, box, n3]))).toEqual(["n3", "n2", "n1"]);
  });

  describe("for the menu previews", () => {
    const hero = product({ id: "hero" });
    const catalog = (extra: Partial<Parameters<typeof previewFor>[0]> = {}) => ({
      products: fragrances,
      collections: [{ cover: "w3" }],
      byId: new Map(fragrances.map((p) => [p.id, p])),
      hero,
      ...extra,
    });

    it("follows the live catalogue", () => {
      expect(previewFor(catalog(), "women")?.id).toBe("w3");
      expect(previewFor(catalog(), "men")?.id).toBe("m1");
      expect(previewFor(catalog(), "collections")?.id).toBe("w3");
      expect(previewFor(catalog(), "best")?.id).toBe("m1");
      expect(previewFor(catalog(), "new")?.id).toBe("w3");
    });

    it("shows the hero where nothing better exists", () => {
      for (const key of ["hero", "unbox", "about"] as const) expect(previewFor(catalog(), key)?.id, key).toBe("hero");
      expect(previewFor(catalog({ collections: [] }), "collections")?.id).toBe("hero");
      expect(previewFor(catalog({ collections: [{ cover: "gone" }] }), "collections")?.id).toBe("hero");
      expect(previewFor(catalog({ products: [], byId: new Map() }), "best")?.id).toBe("hero");
      expect(previewFor(catalog({ products: [], byId: new Map() }), "new")?.id).toBe("hero");
    });
  });
});

describe("related products", () => {
  const base = product({ id: "base", families: ["amber", "woody"], moods: ["magnetic", "fearless"], notes: { top: ["Saffron"], heart: ["Rose"], base: ["Oud", "Amber"] }, popularity: 50 });
  // scores: popularity/100 + 4 for the same main family + 2.5 per shared family + 1.5 per shared mood + 0.8 per shared note, minus 5 when sold out
  const sameFamily = product({ id: "same-family", families: ["amber"], moods: ["playful"], popularity: 50 }); // 0.5 + 4 + 2.5 = 7.0
  const twin = product({ id: "twin", families: ["woody", "amber"], moods: ["magnetic"], notes: { top: ["Saffron"], heart: ["Rose"], base: [] }, popularity: 50 }); // 0.5 + 5 + 1.5 + 1.6 = 8.6
  const stranger = product({ id: "stranger", families: ["aquatic"], moods: ["playful"], popularity: 100 }); // 1.0
  const soldOutStranger = product({ id: "sold-out-stranger", families: ["aquatic"], moods: ["playful"], popularity: 100, stock: 0 }); // 1.0 - 5
  const soldOutTwin = product({ id: "sold-out-twin", families: ["amber", "woody"], moods: ["magnetic", "fearless"], notes: { top: ["Saffron"], heart: ["Rose"], base: ["Oud", "Amber"] }, popularity: 50, stock: 0 }); // 0.5 + 4 + 5 + 3 + 3.2 - 5

  it("ranks by family, mood and shared notes, with the more loved first among equals", () => {
    expect(ids(relatedProducts(base, [stranger, sameFamily, twin]))).toEqual(["twin", "same-family", "stranger"]);
  });

  it("never offers the product itself, and drops sold-out products that are not close", () => {
    expect(ids(relatedProducts(base, [base, sameFamily, soldOutStranger]))).toEqual(["same-family"]);
  });

  it("still offers a sold-out product that is nearly the same scent", () => {
    expect(ids(relatedProducts(base, [sameFamily, twin, soldOutTwin]))).toEqual(["sold-out-twin", "twin", "same-family"]);
  });

  it("stops at the limit and copes with an empty pool", () => {
    expect(relatedProducts(base, [sameFamily, twin, stranger], 2)).toHaveLength(2);
    expect(relatedProducts(base, [])).toEqual([]);
    expect(relatedProducts(base, [base])).toEqual([]);
    expect(relatedProducts(base, Array.from({ length: 10 }, (_, i) => product({ id: `x${i}` }))).length).toBe(4);
  });

  it("works on the sample catalogue: four others, none of them the product itself", async () => {
    const t = await createTestContext({ seed: true });
    const { products } = await loadCatalog(t.ctx.db);
    for (const p of products.filter((x) => x.kind === "fragrance")) {
      const related = relatedProducts(p, products);
      expect(related, p.id).toHaveLength(4);
      expect(ids(related), p.id).not.toContain(p.id);
      expect(new Set(ids(related)).size, p.id).toBe(4);
    }
  });
});
