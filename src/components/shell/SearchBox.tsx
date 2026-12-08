"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { ProductImage } from "@/components/product/ProductImage";
import { POPULAR_SEARCHES } from "@/data/nav";
import type { ProductSummary } from "@/data/catalog";
import { useLiveCatalog } from "@/lib/commerce/live";
import { matchingNotes, searchFamilies, searchProducts } from "@/lib/commerce/search";
import { cn } from "@/lib/cn";
import { formatPKR } from "@/lib/format";
import { useUIStore } from "@/store/useUIStore";

interface Option {
  id: string;
  href: string;
  label: string;
  sub?: string;
  hint?: string;
  kind: "product" | "family" | "note" | "term" | "all";
  product?: ProductSummary;
}

/**
 * Search with suggestions: fragrances (with their picture and price), scent families and notes as you type, popular
 * searches before you do. A proper combobox: arrow keys move through the list, Enter opens, Escape closes. It matches
 * names, notes ("saffron"), families and moods and ranks by relevance.
 */
export function SearchBox({ className, autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const catalog = useLiveCatalog();
  const uid = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const deferred = useDeferredValue(q);
  const setSearchOpen = useUIStore((s) => s.setSearchOpen);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const options = useMemo<Option[]>(() => {
    const term = deferred.trim();
    if (!term) {
      // the best sellers' names first (so the suggestions follow what is actually on sale), then scent words
      const names = catalog.filter((p) => p.isBestseller && p.stock > 0).sort((a, b) => b.popularity - a.popularity).slice(0, 2).map((p) => p.name);
      return [...new Set([...names, ...POPULAR_SEARCHES])].map((t) => ({ id: `t-${t}`, kind: "term" as const, href: `/shop?q=${encodeURIComponent(t)}`, label: t }));
    }
    return [
      ...searchProducts(catalog, term, 5).map((p) => ({
        id: `p-${p.id}`,
        kind: "product" as const,
        href: `/product/${p.slug}`,
        label: p.name,
        sub: `${p.format} · ${p.concentration}`,
        hint: formatPKR(p.salePrice ?? p.price),
        product: p,
      })),
      ...searchFamilies(term, 2).map((f) => ({ id: `f-${f.id}`, kind: "family" as const, href: `/shop?family=${f.id}`, label: f.name, sub: "Scent family", hint: "Browse" })),
      ...matchingNotes(catalog, term, 2).map((n) => ({
        id: `n-${n.note}`,
        kind: "note" as const,
        href: `/shop?q=${encodeURIComponent(n.note)}`,
        label: `Notes of ${n.note.toLowerCase()}`,
        sub: `${n.count} ${n.count === 1 ? "fragrance" : "fragrances"}`,
      })),
      { id: "all", kind: "all" as const, href: `/shop?q=${encodeURIComponent(term)}`, label: `See all results for “${term}”` },
    ];
  }, [deferred, catalog]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    setSearchOpen(false);
    onDone?.();
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === "Escape") {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      } else {
        setQ("");
        onDone?.();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = options[active];
      if (opt) go(opt.href);
      else if (q.trim()) go(`/shop?q=${encodeURIComponent(q.trim())}`);
    }
  };

  const listId = `${uid}-list`;
  const searching = deferred.trim().length > 0;
  const noProducts = searching && !options.some((o) => o.kind === "product");

  return (
    <div ref={rootRef} className={cn("relative", className)} role="search">
      <label htmlFor={`${uid}-input`} className="sr-only">
        Search fragrances, notes and scent families
      </label>
      <div className="relative">
        <Search aria-hidden="true" strokeWidth={1.7} className="pointer-events-none absolute left-5 top-1/2 h-[1.15rem] w-[1.15rem] -translate-y-1/2 text-muted" />
        <input
          id={`${uid}-input`}
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${uid}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Search fragrances, notes, moods…"
          className="h-12 w-full rounded-full bg-fg/[0.06] pl-12 pr-12 text-[0.95rem] outline-none ring-1 ring-transparent transition-all placeholder:text-muted/80 hover:bg-fg/[0.08] focus:bg-white focus:ring-2 focus:ring-fg [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full hover:bg-fg/10"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+0.6rem)] z-[70] overflow-hidden rounded-[1.6rem] bg-white shadow-lift ring-1 ring-fg/10">
          {!searching && <p className="eyebrow px-5 pb-1 pt-4 text-muted">Popular searches</p>}
          <ul id={listId} role="listbox" aria-label="Search suggestions" className="max-h-[min(26rem,70svh)] overflow-y-auto overscroll-contain p-2" data-lenis-prevent>
            {options.map((o, i) => (
              <li
                key={o.id}
                id={`${uid}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(o.href)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors",
                  i === active ? "bg-fg/[0.07]" : "hover:bg-fg/5",
                  o.kind === "all" && "mt-1 border-t border-line font-display font-bold"
                )}
              >
                {o.kind === "product" && o.product ? (
                  <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-xl" style={{ background: o.product.wash }}>
                    <ProductImage product={o.product} sizes="48px" />
                  </span>
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-fg/[0.06] text-muted">
                    {o.kind === "all" ? <ArrowRight className="h-5 w-5" /> : <Search className="h-4 w-4" />}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.95rem] font-semibold">{o.label}</span>
                  {o.sub && <span className="block truncate text-xs text-muted">{o.sub}</span>}
                </span>
                {o.hint && <span className="tnum shrink-0 text-sm font-bold text-muted">{o.hint}</span>}
              </li>
            ))}
          </ul>
          {noProducts && <p className="px-5 pb-4 text-sm text-muted">No exact matches. Try a scent note like vanilla, saffron or cedar.</p>}
        </div>
      )}
    </div>
  );
}
