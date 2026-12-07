"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { pageNameFor } from "@/data/nav";
import { isCalmRoute } from "@/data/nav";
import { useUIStore } from "@/store/useUIStore";

interface TransitionApi {
  go: (href: string) => void;
}

const TransitionContext = createContext<TransitionApi | null>(null);

/** Three panels rise over the screen: warm black, the one red, deepest black. */
const LAYERS = ["#e9e2d4", "#d41f27", "#f8f5ef"] as const;

/** GSAP is only needed for the curtain, so it loads the first time one is played. */
const loadGsap = () => import("@/lib/gsap").then((m) => m.gsap);

/**
 * Route transitions for the storytelling pages: panels rise over the page, the router navigates underneath, then they
 * lift away. Shopping, account and checkout pages skip it so those are instant. Reduced-motion visitors never see it.
 */
export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const failsafeRef = useRef<number | null>(null);
  const setMenuOpen = useUIStore((s) => s.setMenuOpen);

  const reveal = useCallback(() => {
    const root = rootRef.current;
    if (!root || !busyRef.current) return;
    if (failsafeRef.current) window.clearTimeout(failsafeRef.current);
    loadGsap().then((gsap) => {
      const layers = root.querySelectorAll("[data-layer]");
      gsap
        .timeline({
          onComplete: () => {
            gsap.set(root, { display: "none" });
            busyRef.current = false;
          },
        })
        .to(labelRef.current, { opacity: 0, y: -24, duration: 0.3, ease: "power2.in" })
        .to(layers, { yPercent: -100, duration: 0.8, ease: "power4.inOut", stagger: { each: 0.08, from: "end" } }, "-=0.05");
    });
  }, []);

  const go = useCallback(
    (href: string) => {
      const target = href.split("#")[0].split("?")[0] || "/";
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (busyRef.current) return;
      const turn = !isCalmRoute(target) && !isCalmRoute(pathname);
      if (reduce || !turn || target === pathname || !rootRef.current) {
        setMenuOpen(false);
        router.push(href);
        return;
      }
      busyRef.current = true;
      const root = rootRef.current;
      const layers = root.querySelectorAll("[data-layer]");
      if (labelRef.current) labelRef.current.textContent = pageNameFor(target);
      loadGsap().then((gsap) => {
        gsap.set(root, { display: "block" });
        gsap.set(layers, { yPercent: 100 });
        gsap.set(labelRef.current, { opacity: 0, y: 30 });
        gsap
          .timeline({
            onComplete: () => {
              setMenuOpen(false);
              router.push(href);
              // If the navigation never lands, don't leave the visitor stranded.
              failsafeRef.current = window.setTimeout(reveal, 3200);
            },
          })
          .to(layers, { yPercent: 0, duration: 0.7, ease: "power4.inOut", stagger: 0.08 })
          .to(labelRef.current, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, "-=0.3");
      });
    },
    [pathname, reveal, router, setMenuOpen]
  );

  // The new route has committed: lift the curtain.
  useEffect(() => {
    if (!busyRef.current) return;
    const t = window.setTimeout(reveal, 160);
    return () => window.clearTimeout(t);
  }, [pathname, reveal]);

  const api = useMemo(() => ({ go }), [go]);

  return (
    <TransitionContext.Provider value={api}>
      {children}
      <div ref={rootRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[95] overflow-hidden" style={{ display: "none" }}>
        {LAYERS.map((bg) => (
          <div key={bg} data-layer className="curtain-layer" style={{ background: bg }} />
        ))}
        <div className="absolute inset-0 grid place-items-center">
          <div ref={labelRef} className="display-xl text-fg" style={{ opacity: 0 }} />
        </div>
      </div>
    </TransitionContext.Provider>
  );
}

export function useTransition(): TransitionApi {
  const ctx = useContext(TransitionContext);
  if (!ctx) throw new Error("useTransition must be used inside TransitionProvider");
  return ctx;
}

/** Drop-in replacement for next/link that plays the page transition. Outside the shell it is a plain link. */
export function TLink({ href, onClick, children, ...rest }: ComponentProps<typeof Link>) {
  const ctx = useContext(TransitionContext);
  if (!ctx) {
    return (
      <Link href={href} onClick={onClick} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <TransitionLink go={ctx.go} href={href} onClick={onClick} {...rest}>
      {children}
    </TransitionLink>
  );
}

/** Links are fetched when someone is about to use them (hover, focus or touch), not all at once when they scroll into view. */
const warmed = new Set<string>();

function TransitionLink({
  go, href, onClick, onPointerEnter, onFocus, onTouchStart, children, ...rest
}: ComponentProps<typeof Link> & { go: TransitionApi["go"] }) {
  const router = useRouter();
  const url = typeof href === "string" ? href : (href.pathname ?? "/");
  const external = /^(https?:)?\/\//.test(url) || url.startsWith("mailto:") || url.startsWith("tel:") || url.startsWith("#") || rest.target === "_blank";

  const warm = () => {
    if (external || warmed.has(url)) return;
    warmed.add(url);
    router.prefetch(url);
  };

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (external) return;
    e.preventDefault();
    go(url);
  };

  return (
    <Link
      href={href}
      prefetch={false}
      onClick={handleClick}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        warm();
      }}
      onFocus={(e) => {
        onFocus?.(e);
        warm();
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        warm();
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
