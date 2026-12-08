"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { CONCENTRATION_INFO, FAMILIES, GENDERS, concentrationId, type Gender, type ProductSummary } from "@/data/catalog";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { HEADER_NAV, type MegaId } from "@/data/nav";
import { sortProducts } from "@/lib/commerce/filters";
import { useUIStore } from "@/store/useUIStore";
import { cn } from "@/lib/cn";
import { TLink } from "./Transition";

const inStock = (list: ProductSummary[]) => list.filter((p) => p.stock > 0);
const top = (list: ProductSummary[], n = 2) => sortProducts(inStock(list), "popular").slice(0, n);

/* ───────────────────────── building blocks ───────────────────────── */

function Col({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="eyebrow mb-3 border-b border-line px-3 pb-3 text-muted">{title}</p>
      <ul className="grid gap-0.5">{children}</ul>
    </div>
  );
}

function Item({ href, label, hint, count, accent }: { href: string; label: string; hint?: string; count?: number; accent?: boolean }) {
  return (
    <li>
      <TLink href={href} className="group flex items-start justify-between gap-4 rounded-2xl px-3 py-2.5 transition-colors hover:bg-fg/5">
        <span className="min-w-0">
          <span className={cn("block font-display text-[0.98rem] font-bold leading-snug transition-colors group-hover:text-accent-text", accent && "text-accent-text")}>{label}</span>
          {hint && <span className="mt-0.5 block max-w-[30ch] text-[0.8rem] leading-snug text-muted">{hint}</span>}
        </span>
        {count !== undefined && <span className="tnum mt-0.5 shrink-0 rounded-full bg-fg/[0.06] px-2 py-0.5 text-xs text-muted">{count}</span>}
      </TLink>
    </li>
  );
}

/** A product in the menu: its studio render on a pool of its own colour, then name, line and price. */
function Feature({ product: p }: { product: ProductSummary }) {
  return (
    <li>
      <TLink href={`/product/${p.slug}`} className="group block">
        <span className="relative block aspect-[4/5] overflow-hidden rounded-[1.25rem] shadow-paper ring-1 ring-fg/5" style={{ background: p.wash }}>
          <ProductImage product={p} sizes="220px" className="transition-transform duration-700 ease-out-expo group-hover:scale-[1.05]" />
          {(p.isBestseller || p.isLimited || p.isNew) && (
            <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-1 font-display text-[0.62rem] font-extrabold uppercase tracking-wider shadow-paper">{p.isLimited ? "Limited" : p.isBestseller ? "Best seller" : "New"}</span>
          )}
        </span>
        <span className="mt-3.5 block px-1">
          <span className="block font-display text-[1.05rem] font-bold leading-tight">{p.name}</span>
          <span className="mt-1 block text-xs text-muted">{p.format} · {p.concentration}</span>
          <Price price={p.salePrice ?? p.price} compareAt={p.salePrice ? p.price : undefined} size="sm" className="mt-2" />
        </span>
      </TLink>
    </li>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t border-line bg-surface-2/60 px-10 py-5 text-sm">{children}</div>;
}
function FootLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <TLink href={href} className="group inline-flex items-center gap-2 font-display font-bold text-fg transition-colors hover:text-flag">
      {children}
      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
    </TLink>
  );
}

/* ───────────────────────── the panels ───────────────────────── */

function ShopPanel() {
  const { products: PRODUCTS, categories } = useCatalog();
  const types = CONCENTRATION_INFO;
  const extras = categories.filter((c) => c.count > 0 && ["gifts", "discovery", "limited", "best", "new", "trending"].includes(c.id));
  return (
    <>
      <div className="grid gap-12 px-10 py-10 lg:grid-cols-[1fr_1fr_1fr_minmax(0,1.15fr)]">
        <Col title="Shop by">
          <Item href="/shop" label="All fragrances" hint="The whole house, filtered your way." count={PRODUCTS.length} />
          {GENDERS.map((g) => (
            <Item key={g.id} href={`/shop?gender=${g.id}`} label={g.title} hint={g.blurb} count={PRODUCTS.filter((p) => p.gender === g.id).length} />
          ))}
        </Col>
        <Col title="Concentration">
          {types.map((t) => (
            <Item key={t.id} href={`/shop?conc=${t.id}`} label={t.label} hint={t.blurb} count={PRODUCTS.filter((p) => concentrationId(p.concentration) === t.id).length} />
          ))}
        </Col>
        <Col title="Sets & specials">
          {extras.map((c) => (
            <Item key={c.id} href={c.href} label={c.name} count={c.count} />
          ))}
        </Col>
        <div>
          <p className="eyebrow mb-5 border-b border-line pb-4 text-muted">Best sellers</p>
          <ul className="grid grid-cols-2 gap-5">
            {top(PRODUCTS.filter((p) => p.isBestseller)).map((p) => (
              <Feature key={p.id} product={p} />
            ))}
          </ul>
        </div>
      </div>
      <Footer>
        <FootLink href="/shop">All fragrances</FootLink>
        <FootLink href="/unbox">The unboxing: open a BADDIE box in 3D</FootLink>
        <FootLink href="/#discover">Not sure? Find your flag in three questions</FootLink>
      </Footer>
    </>
  );
}

function GenderPanel({ gender }: { gender: Gender }) {
  const { products: PRODUCTS } = useCatalog();
  const info = GENDERS.find((g) => g.id === gender)!;
  // everything the "shop women/men/unisex" link will list, sets included, so the numbers match the page
  const mine = PRODUCTS.filter((p) => p.gender === gender);
  const families = FAMILIES.map((f) => ({ f, n: mine.filter((p) => p.families.includes(f.id)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 6);
  const base = `/shop?gender=${gender}`;
  const sets = PRODUCTS.filter((p) => p.kind !== "fragrance" && p.gender === gender).length;
  return (
    <>
      <div className="grid gap-12 px-10 py-10 lg:grid-cols-[1fr_1fr_1fr_minmax(0,1.15fr)]">
        <Col title={info.title}>
          <Item href={base} label={`All ${info.label.toLowerCase()}’s fragrances`} count={mine.length} />
          <Item href={`${base}&list=best`} label="Best sellers" count={mine.filter((p) => p.isBestseller).length} />
          <Item href={`${base}&list=new`} label="New arrivals" count={mine.filter((p) => p.isNew).length} />
          <Item href={`${base}&list=trending`} label="Trending" count={mine.filter((p) => p.isTrending).length} />
          {mine.some((p) => p.isLimited) && <Item href={`${base}&limited=1`} label="Limited edition" count={mine.filter((p) => p.isLimited).length} />}
          {sets > 0 && <Item href={`${base}&kind=gift-set,discovery-set`} label="Gift & discovery sets" count={sets} />}
        </Col>
        <Col title="By type">
          {CONCENTRATION_INFO.map((c) => ({ c, n: mine.filter((p) => concentrationId(p.concentration) === c.id).length }))
            .filter((x) => x.n > 0)
            .map(({ c, n }) => (
              <Item key={c.id} href={`${base}&conc=${c.id}`} label={c.label} count={n} />
            ))}
        </Col>
        <Col title="By scent">
          {families.map(({ f, n }) => (
            <Item key={f.id} href={`${base}&family=${f.id}`} label={f.name} count={n} />
          ))}
        </Col>
        <div>
          <p className="eyebrow mb-5 border-b border-line pb-4 text-muted">Most loved</p>
          <ul className="grid grid-cols-2 gap-5">
            {top(mine).map((p) => (
              <Feature key={p.id} product={p} />
            ))}
          </ul>
        </div>
      </div>
      <Footer>
        <p className="max-w-[60ch] text-muted">{info.blurb}</p>
        <FootLink href={base}>Shop {info.label.toLowerCase()}</FootLink>
      </Footer>
    </>
  );
}

function CollectionsPanel() {
  const { collections, byId } = useCatalog();
  return (
    <>
      <div className="px-10 py-10">
        <ul className="grid grid-cols-4 gap-x-6 gap-y-8">
          {collections.map((c) => {
            const cover = byId.get(c.cover);
            return (
              <li key={c.id}>
                <TLink href={`/collections/${c.id}`} className="group flex items-center gap-5">
                  <span className="relative block aspect-[4/5] w-[5.5rem] shrink-0 overflow-hidden rounded-[1.25rem] shadow-paper ring-1 ring-fg/5" style={{ background: c.wash }}>
                    {cover && <ProductImage product={cover} sizes="110px" className="transition-transform duration-700 ease-out-expo group-hover:scale-110" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[1.1rem] font-bold leading-tight transition-colors group-hover:text-accent-text">{c.name}</span>
                    <span className="mt-1.5 block text-[0.8rem] leading-snug text-muted">{c.tagline}</span>
                    <span className="tnum mt-1.5 block text-xs text-muted">{c.productIds.length} {c.productIds.length === 1 ? "product" : "products"}</span>
                  </span>
                </TLink>
              </li>
            );
          })}
        </ul>
      </div>
      <Footer>
        <FootLink href="/collections">All collections</FootLink>
        <FootLink href="/shop?limited=1">Limited edition</FootLink>
        <FootLink href="/unbox">The unboxing</FootLink>
      </Footer>
    </>
  );
}

/* ───────────────────────── the nav row ───────────────────────── */

/**
 * The desktop navigation row. Hover or click an item with a chevron and its panel opens under the header: a hairline
 * grid of ways in plus two products, built from the live catalogue. Escape, a click outside or a page change closes it.
 * Panels mount the first time they open, so the menu costs nothing until it is used.
 */
export function HeaderNav() {
  const pathname = usePathname();
  const menuOpen = useUIStore((s) => s.menuOpen);
  const [open, setOpen] = useState<MegaId | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const rootRef = useRef<HTMLElement>(null);
  const timer = useRef<number | null>(null);

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
  };
  const show = (id: MegaId) => {
    clear();
    setOpen(id);
    setSeen((s) => (s.has(id) ? s : new Set(s).add(id)));
  };
  const hideSoon = (ms = 170) => {
    clear();
    timer.current = window.setTimeout(() => setOpen(null), ms);
  };

  // a page change closes the menu (adjusting state while rendering rather than in an effect)
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(null);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const panels = useMemo<Record<MegaId, ReactNode>>(
    () => ({
      shop: <ShopPanel />,
      women: <GenderPanel gender="women" />,
      men: <GenderPanel gender="men" />,
      unisex: <GenderPanel gender="unisex" />,
      collections: <CollectionsPanel />,
    }),
    []
  );

  const SHOW = { always: "", wide: "hidden min-[1360px]:block", ultra: "hidden min-[1640px]:block" } as const;

  return (
    <nav ref={rootRef} aria-label="Main" className={cn("hidden min-w-0 min-[1100px]:block", menuOpen && "min-[1100px]:invisible")}>
      <ul className="flex items-center justify-center gap-0.5">
        {HEADER_NAV.map((item) => {
          const mega = "mega" in item && item.mega ? (item.id as MegaId) : null;
          const isOpen = mega !== null && open === mega;
          return (
            <li
              key={item.id}
              className={cn("static", SHOW[item.show])}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (mega) show(mega);
                else hideSoon(60);
              }}
              onPointerLeave={(e) => e.pointerType === "mouse" && mega && hideSoon()}
            >
              <div className={cn("flex items-center rounded-full transition-colors hover:bg-fg/[0.06]", isOpen && "bg-fg/[0.06]")}>
                <TLink
                  href={item.href}
                  className={cn("nav-link inline-flex h-10 items-center whitespace-nowrap rounded-full transition-colors", mega ? "pl-3.5 pr-1" : "px-3.5", isOpen && "text-accent-text")}
                  aria-current={pathname === item.href ? "page" : undefined}
                >
                  {item.label}
                </TLink>
                {mega && (
                  <button
                    type="button"
                    onClick={() => (isOpen ? setOpen(null) : show(mega))}
                    aria-expanded={isOpen}
                    aria-controls={`mega-${mega}`}
                    aria-label={`${isOpen ? "Close" : "Open"} the ${item.label} menu`}
                    className="grid h-10 w-7 place-items-center rounded-full pr-1 text-muted transition-colors hover:text-fg"
                  >
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", isOpen && "rotate-180")} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}
              </div>
              {mega && (
                <div
                  id={`mega-${mega}`}
                  inert={!isOpen}
                  onPointerEnter={clear}
                  className={cn(
                    "absolute inset-x-0 top-full z-[66] mt-2 overflow-hidden rounded-[2rem] bg-white shadow-lift ring-1 ring-fg/10 transition-[opacity,transform,visibility] duration-[350ms] ease-out-expo",
                    isOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
                  )}
                >
                  {seen.has(mega) && panels[mega]}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
