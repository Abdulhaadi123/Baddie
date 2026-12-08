"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { ProductCard } from "@/components/product/ProductCard";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { CONCENTRATION_INFO, FAMILIES, GENDERS, KINDS, LISTS, MOODS, PRICE_BUCKETS, type ProductSummary } from "@/data/catalog";
import { useLiveCatalog } from "@/lib/commerce/live";
import { EMPTY_FILTERS, SORTS, activeFilterCount, applyFilters, facetCounts, parseFilters, serializeFilters, type ShopFilters, type SortId } from "@/lib/commerce/filters";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { lockScroll, unlockScroll } from "@/lib/scroll";

type ListKey = "genders" | "concs" | "kinds" | "families" | "moods";
const PAGE = 12;

/** One row of a filter group: a box, a label and how many results it would give. */
function Option({ checked, onChange, label, count, type = "checkbox" }: { checked: boolean; onChange: () => void; label: string; count?: number; type?: "checkbox" | "radio" }) {
  const empty = count === 0 && !checked;
  return (
    <label className={cn("group flex cursor-pointer items-center gap-3 py-1.5 text-[0.92rem] transition-opacity", empty && "opacity-40")}>
      <input type={type} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          "grid h-[1.1rem] w-[1.1rem] shrink-0 place-items-center border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-flag",
          type === "radio" ? "rounded-full" : "rounded-md",
          checked ? "border-fg bg-fg text-bg" : "border-fg/35 group-hover:border-fg"
        )}
      >
        {checked && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="tnum text-xs text-muted">{count}</span>}
    </label>
  );
}

function Group({ title, children, open = true }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group/g border-b border-line py-5 first:pt-0">
      <summary className="flex cursor-pointer list-none items-center justify-between font-display text-[1.02rem] font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 transition-transform duration-300 group-open/g:rotate-180" aria-hidden="true" />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function FilterPanel({ filters, counts, toggle, update, lockedCollection }: { filters: ShopFilters; counts: ReturnType<typeof facetCounts>; toggle: (k: ListKey, v: string) => void; update: (p: Partial<ShopFilters>) => void; lockedCollection?: string }) {
  const priceId = PRICE_BUCKETS.find((b) => b.min === filters.priceMin && b.max === filters.priceMax)?.id;
  return (
    <div>
      <Group title="Who it is for">
        {GENDERS.map((g) => (
          <Option key={g.id} checked={filters.genders.includes(g.id)} onChange={() => toggle("genders", g.id)} label={g.label} count={counts.genders[g.id]} />
        ))}
      </Group>
      <Group title="Concentration">
        {CONCENTRATION_INFO.map((c) => (
          <Option key={c.id} checked={filters.concs.includes(c.id)} onChange={() => toggle("concs", c.id)} label={c.label} count={counts.concs[c.id]} />
        ))}
      </Group>
      <Group title="Type">
        {KINDS.map((k) => (
          <Option key={k.id} checked={filters.kinds.includes(k.id)} onChange={() => toggle("kinds", k.id)} label={k.label} count={counts.kinds[k.id]} />
        ))}
      </Group>
      <Group title="Fragrance family">
        {FAMILIES.map((f) => (
          <Option key={f.id} checked={filters.families.includes(f.id)} onChange={() => toggle("families", f.id)} label={f.name} count={counts.families[f.id]} />
        ))}
      </Group>
      <Group title="Mood" open={false}>
        {MOODS.map((m) => (
          <Option key={m.id} checked={filters.moods.includes(m.id)} onChange={() => toggle("moods", m.id)} label={m.label} count={counts.moods[m.id]} />
        ))}
      </Group>
      <Group title="Price">
        {PRICE_BUCKETS.map((b) => (
          <Option
            key={b.id}
            type="radio"
            checked={priceId === b.id}
            onChange={() => (priceId === b.id ? update({ priceMin: undefined, priceMax: undefined }) : update({ priceMin: b.min, priceMax: b.max === 9_999_999 ? undefined : b.max }))}
            label={b.label}
            count={counts.price[b.id]}
          />
        ))}
      </Group>
      <Group title="Collections" open={false}>
        {LISTS.map((l) => (
          <Option key={l.id} type="radio" checked={filters.list === l.id} onChange={() => update({ list: filters.list === l.id ? undefined : l.id })} label={l.label} count={counts.lists[l.id]} />
        ))}
        {!lockedCollection &&
          Object.entries(counts.collections).map(([id, n]) => (
            <Option key={id} type="radio" checked={filters.collection === id} onChange={() => update({ collection: filters.collection === id ? undefined : id })} label={id.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())} count={n} />
          ))}
      </Group>
      <Group title="Availability">
        <Option checked={filters.inStock} onChange={() => update({ inStock: !filters.inStock })} label="In stock" count={counts.inStock} />
        <Option checked={filters.onSale} onChange={() => update({ onSale: !filters.onSale })} label="On sale" count={counts.onSale} />
        <Option checked={filters.limited} onChange={() => update({ limited: !filters.limited })} label="Limited edition" count={counts.limited} />
      </Group>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <li>
      <button type="button" onClick={onRemove} className="group inline-flex h-9 items-center gap-2 rounded-full bg-surface pl-4 pr-3 font-display text-[0.85rem] font-bold ring-1 ring-fg/25 transition-colors hover:bg-fg hover:text-bg hover:ring-fg" aria-label={`Remove filter ${label}`}>
        {label} <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}

function ShopInner({ lockedCollection, heading }: { lockedCollection?: string; heading?: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const catalog = useLiveCatalog();
  const { collections } = useCatalog();
  const [drawer, setDrawer] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [q, setQ] = useState(sp.get("q") ?? "");

  const filters = useMemo(() => {
    const f = parseFilters(sp, collections);
    if (lockedCollection) f.collection = lockedCollection;
    return f;
  }, [sp, lockedCollection, collections]);
  const key = serializeFilters(filters);
  const results = useMemo(() => applyFilters(catalog, filters), [catalog, filters]);
  const counts = useMemo(() => facetCounts(catalog, filters, collections), [catalog, filters, collections]);
  const active = activeFilterCount(filters) - (lockedCollection ? 1 : 0);

  const update = useCallback(
    (patch: Partial<ShopFilters>) => {
      const next = { ...filters, ...patch };
      if (lockedCollection) next.collection = undefined;
      const qs = serializeFilters(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [filters, lockedCollection, pathname, router]
  );
  const toggle = useCallback(
    (k: ListKey, v: string) => {
      const cur = filters[k] as string[];
      update({ [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } as Partial<ShopFilters>);
    },
    [filters, update]
  );

  // typing in the search box updates the URL after a short pause
  useEffect(() => {
    if (q === filters.q) return;
    const t = window.setTimeout(() => update({ q: q.trim() }), 260);
    return () => window.clearTimeout(t);
  }, [q, filters.q, update]);
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => setShown(PAGE), [key]);

  useEffect(() => {
    if (!drawer) return;
    lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => {
      unlockScroll();
      window.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const chips: { label: string; remove: () => void }[] = [
    ...filters.genders.map((v) => ({ label: GENDERS.find((g) => g.id === v)?.label ?? v, remove: () => toggle("genders", v) })),
    ...filters.concs.map((v) => ({ label: CONCENTRATION_INFO.find((c) => c.id === v)?.short ?? v, remove: () => toggle("concs", v) })),
    ...filters.kinds.map((v) => ({ label: KINDS.find((k) => k.id === v)?.label ?? v, remove: () => toggle("kinds", v) })),
    ...(filters.list ? [{ label: LISTS.find((l) => l.id === filters.list)?.label ?? "", remove: () => update({ list: undefined }) }] : []),
    ...filters.families.map((v) => ({ label: FAMILIES.find((f) => f.id === v)?.name ?? v, remove: () => toggle("families", v) })),
    ...filters.moods.map((v) => ({ label: MOODS.find((m) => m.id === v)?.label ?? v, remove: () => toggle("moods", v) })),
    ...(!lockedCollection && filters.collection ? [{ label: filters.collection.replace(/-/g, " "), remove: () => update({ collection: undefined }) }] : []),
    ...(filters.priceMin !== undefined || filters.priceMax !== undefined
      ? [{ label: PRICE_BUCKETS.find((b) => b.min === filters.priceMin)?.label ?? "Price", remove: () => update({ priceMin: undefined, priceMax: undefined }) }]
      : []),
    ...(filters.inStock ? [{ label: "In stock", remove: () => update({ inStock: false }) }] : []),
    ...(filters.onSale ? [{ label: "On sale", remove: () => update({ onSale: false }) }] : []),
    ...(filters.limited ? [{ label: "Limited edition", remove: () => update({ limited: false }) }] : []),
    ...(filters.q ? [{ label: `“${filters.q}”`, remove: () => update({ q: "" }) }] : []),
  ];
  const clear = () => update({ ...EMPTY_FILTERS, sort: filters.sort, collection: undefined });
  const visible: ProductSummary[] = results.slice(0, shown);

  const panel = <FilterPanel filters={filters} counts={counts} toggle={toggle} update={update} lockedCollection={lockedCollection} />;

  return (
    <div className="page-container section-y-sm !pt-10">
      <div className="grid gap-x-12 lg:grid-cols-[15.5rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)]">
        {/* filters: a column on wide screens, a drawer on small ones */}
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100svh-var(--header-h)-2rem)] overflow-y-auto pr-3 [scrollbar-width:thin]" data-lenis-prevent>
            <div className="mb-5 flex items-center justify-between">
              <p className="eyebrow">Filters{active > 0 && <span className="tnum text-flag"> · {active}</span>}</p>
              {active > 0 && (
                <button type="button" onClick={clear} className="text-xs text-muted underline-offset-4 hover:text-fg hover:underline">
                  Clear all
                </button>
              )}
            </div>
            {panel}
          </div>
        </aside>

        <div className="min-w-0" id="results">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line pb-5">
            <button type="button" onClick={() => setDrawer(true)} className="inline-flex h-11 items-center gap-2.5 rounded-full px-5 font-display text-[0.92rem] font-bold ring-2 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg lg:hidden">
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Filters{active > 0 && <span className="tnum text-flag">({active})</span>}
            </button>
            <p className="tnum text-sm text-muted" aria-live="polite">
              {heading ? `${heading} · ` : ""}
              {plural(results.length, "product")}
            </p>
            <div className="ml-auto flex flex-wrap items-center gap-3">
              <label className="relative">
                <span className="sr-only">Search the shop</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" strokeWidth={1.5} aria-hidden="true" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="field field-pill !min-h-11 !w-[10.5rem] !py-2 !pl-11 sm:!w-[14rem]" />
              </label>
              <label className="flex items-center gap-3">
                <span className="eyebrow hidden text-muted sm:block">Sort</span>
                <select value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortId })} className="field field-pill !min-h-11 !w-auto !py-2 text-[0.9rem]" aria-label="Sort products">
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {chips.length > 0 && (
            <ul className="mt-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {chips.map((c) => (
                <Chip key={c.label} label={c.label} onRemove={c.remove} />
              ))}
              <li>
                <button type="button" onClick={clear} className="ml-1 text-xs text-muted underline-offset-4 hover:text-fg hover:underline">
                  Clear all
                </button>
              </li>
            </ul>
          )}

          {results.length === 0 ? (
            <EmptyState className="mt-12" icon={<Search />} title="Nothing matches that." text="Try removing a filter or two, or search for a note like vanilla, saffron or cedar.">
              <Button onClick={clear} variant="solid">
                Clear all filters
              </Button>
            </EmptyState>
          ) : (
            <>
              <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 xl:grid-cols-3">
                {visible.map((p, i) => (
                  <li key={p.id} className="min-w-0">
                    <ProductCard product={p} index={i} priority={i < 3} sizes="(min-width: 1280px) 26vw, (min-width: 1024px) 30vw, 46vw" />
                  </li>
                ))}
              </ul>
              <div className="mt-14 flex flex-col items-center gap-4 border-t border-line pt-10">
                <p className="tnum text-sm text-muted">
                  Showing {visible.length} of {results.length}
                </p>
                {visible.length < results.length && (
                  <Button onClick={() => setShown((n) => n + PAGE)} variant="ghost">
                    Show more
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* mobile filter drawer */}
      <div className={cn("fixed inset-0 z-[84] lg:hidden", !drawer && "pointer-events-none")} aria-hidden={!drawer} inert={!drawer}>
        <button type="button" tabIndex={-1} aria-label="Close filters" onClick={() => setDrawer(false)} className={cn("absolute inset-0 bg-fg/35 backdrop-blur-sm transition-opacity duration-500", drawer ? "opacity-100" : "opacity-0")} />
        <div role="dialog" aria-modal="true" aria-label="Filters" className={cn("absolute inset-y-0 left-0 flex w-[min(24rem,92vw)] flex-col overflow-hidden rounded-r-[2rem] bg-surface shadow-lift transition-transform duration-[600ms] [transition-timing-function:var(--ease-out-expo)]", drawer ? "translate-x-0" : "-translate-x-full")}>
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <p className="eyebrow">Filters{active > 0 && <span className="tnum text-flag"> · {active}</span>}</p>
            <button type="button" onClick={() => setDrawer(false)} aria-label="Close filters" className="grid h-10 w-10 place-items-center rounded-full bg-fg text-bg transition-transform hover:rotate-90">
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-6" data-lenis-prevent>
            {panel}
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-line p-4">
            <Button onClick={clear} variant="ghost">
              Clear all
            </Button>
            <Button onClick={() => setDrawer(false)} variant="solid">
              Show {results.length}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The shop: filters live in the URL (so every view can be shared), results follow as you click. */
export function ShopClient(props: { lockedCollection?: string; heading?: string }) {
  return (
    <Suspense fallback={<div className="page-container section-y-sm min-h-[60svh]" aria-busy="true" />}>
      <ShopInner {...props} />
    </Suspense>
  );
}
