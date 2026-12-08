"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { ProductImage } from "@/components/product/ProductImage";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { MENU_LINKS, QUICK_LINKS } from "@/data/nav";
import { previewFor } from "@/lib/commerce/picks";
import { socialLinks, whatsappLink } from "@/lib/store-settings";
import { gsap } from "@/lib/gsap";
import { trapFocus } from "@/lib/focus";
import { lockScroll, unlockScroll } from "@/lib/scroll";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/store/useUIStore";
import { TLink } from "./Transition";

/**
 * The full-screen menu: three sheets of colour slide up one after another, then every way into the store appears as
 * large numbered type. Hover (or focus) a link and its fragrance steps forward on the right with a line about where
 * the link goes. Underneath: every category as a chip, the service links and the social links.
 */
export function MenuOverlay() {
  const open = useUIStore((s) => s.menuOpen);
  const setMenuOpen = useUIStore((s) => s.setMenuOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [hover, setHover] = useState(0);
  const catalog = useCatalog();
  const wa = whatsappLink(catalog.settings);
  const socials = socialLinks(catalog.settings);
  const categories = catalog.categories.filter((c) => c.count > 0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const panels = root.querySelectorAll("[data-panel]");
    const lines = root.querySelectorAll("[data-line]");
    const extras = root.querySelectorAll("[data-extra]");
    gsap.killTweensOf([panels, lines, extras, root]);

    if (open) {
      wasOpen.current = true;
      lockScroll();
      gsap.set(root, { display: "block" });
      gsap
        .timeline()
        .fromTo(panels, { yPercent: 100 }, { yPercent: 0, duration: 0.75, ease: "power4.inOut", stagger: 0.07 })
        .fromTo(lines, { yPercent: 118 }, { yPercent: 0, duration: 0.9, ease: "power4.out", stagger: 0.05 }, "-=0.4")
        .fromTo(extras, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.06 }, "-=0.7");
      const t = window.setTimeout(() => root.querySelector<HTMLElement>("a[href]")?.focus({ preventScroll: true }), 450);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") setMenuOpen(false);
        if (e.key === "Tab") trapFocus(e, root);
      };
      window.addEventListener("keydown", onKey);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener("keydown", onKey);
      };
    }

    if (wasOpen.current) {
      wasOpen.current = false;
      unlockScroll();
      gsap
        .timeline({ onComplete: () => void gsap.set(root, { display: "none" }) })
        .to(extras, { opacity: 0, duration: 0.2 })
        .to(lines, { yPercent: -118, duration: 0.4, ease: "power3.in", stagger: 0.025 }, 0)
        .to(panels, { yPercent: -100, duration: 0.65, ease: "power4.inOut", stagger: { each: 0.06, from: "end" } }, 0.15);
      document.getElementById("menu-button")?.focus({ preventScroll: true });
    }
  }, [open, setMenuOpen]);

  return (
    <div id="site-menu" ref={rootRef} role="dialog" aria-modal="true" aria-label="Site menu" className="fixed inset-0 z-[60]" style={{ display: "none" }}>
      <div data-panel className="absolute inset-0 bg-flag" />
      <div data-panel className="absolute inset-0 bg-void" />
      <div data-panel className="absolute inset-0 bg-bg" />

      <div
        data-lenis-prevent
        className="relative z-10 mx-auto grid h-full max-w-[calc(var(--content-max)+var(--gutter)*2)] grid-rows-[1fr_auto] gap-8 overflow-y-auto overscroll-contain px-[var(--gutter)] pb-6 pt-[calc(var(--header-h)-0.5rem)] text-fg lg:grid-cols-[1.2fr_1fr] lg:grid-rows-[minmax(0,1fr)_auto] lg:gap-x-16 lg:pb-8 lg:pt-[calc(5.5rem+1rem+var(--bar-h))]"
      >
        <nav aria-label="Primary" className="flex flex-col justify-center lg:min-h-0">
          <ul className="flex flex-col">
            {MENU_LINKS.map((item, i) => (
              <li key={item.href} className="overflow-hidden">
                <div data-line className="will-change-transform">
                  <TLink
                    href={item.href}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    className="group flex items-baseline gap-4 py-[0.55svh] sm:gap-7"
                    data-cursor="Go"
                  >
                    <span className="eyebrow tnum w-7 shrink-0 text-flag sm:w-9">{item.num}</span>
                    <span
                      className="relative font-display font-bold leading-[1.02] tracking-[-0.03em] transition-[transform,color] duration-500 ease-out-expo group-hover:translate-x-3 group-hover:text-flag group-focus-visible:text-flag"
                      style={{ fontSize: "clamp(2rem, min(5.4vw, 6.6svh), 4.6rem)" }}
                    >
                      {item.label}
                    </span>
                    <ArrowUpRight
                      className="hidden h-7 w-7 -translate-x-4 self-center text-flag opacity-0 transition-all duration-500 ease-out-expo group-hover:translate-x-0 group-hover:opacity-100 sm:block"
                      strokeWidth={1.25}
                      aria-hidden="true"
                    />
                  </TLink>
                </div>
              </li>
            ))}
          </ul>
        </nav>

        <aside className="flex flex-col gap-8 lg:min-h-0 lg:justify-between">
          <div data-extra className="relative hidden aspect-[4/5] h-[min(38svh,23rem)] max-w-full self-start lg:block" aria-hidden="true">
            {MENU_LINKS.map((item, i) => {
              const p = previewFor(catalog, item.preview);
              if (!p) return null;
              return (
                <div
                  key={item.href}
                  className={cn(
                    "absolute inset-0 overflow-hidden rounded-[2rem] shadow-lift ring-1 ring-fg/5 transition-all duration-700 ease-out-expo",
                    hover === i ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
                  )}
                  style={{ background: p.wash }}
                >
                  <ProductImage product={p} sizes="22rem" />
                </div>
              );
            })}
          </div>
          <p data-extra className="voice hidden max-w-[28ch] text-[clamp(1.5rem,2.6svh+0.7rem,2.1rem)] leading-tight text-fg/70 lg:block" aria-hidden="true">
            {MENU_LINKS[hover]?.blurb}
          </p>

          <div data-extra>
            <p className="eyebrow mb-4 text-muted">Shop by category</p>
            <ul className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <li key={c.id}>
                  <TLink href={c.href} className="inline-flex h-10 items-center rounded-full bg-surface px-4 font-display text-[0.86rem] font-bold ring-1 ring-fg/15 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                    {c.name}
                  </TLink>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div data-extra className="col-span-full flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-t border-line pt-5 lg:col-span-2 lg:row-start-2">
          <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-[0.95rem]">
            {QUICK_LINKS.map((l) => (
              <TLink key={l.href} href={l.href} className="link-line text-fg/90 hover:text-flag">
                {l.label}
              </TLink>
            ))}
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="link-line text-fg/90 hover:text-flag">
                WhatsApp
              </a>
            )}
          </div>
          {socials.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {socials.map((s) => (
                <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="rounded-full bg-surface px-4 py-2.5 font-display text-sm font-bold ring-1 ring-fg/15 transition-colors hover:bg-fg hover:text-bg">
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
