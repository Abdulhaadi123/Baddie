"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { isCalmRoute } from "@/data/nav";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { getLenis, setLenis } from "@/lib/scroll";

/**
 * Lenis smooth scrolling, driven by GSAP's ticker so ScrollTrigger and Lenis always agree on the scroll position.
 * Skipped for reduced-motion visitors (native scrolling is kept) and on the calm pages (bag, checkout, account).
 */
export function SmoothScroll() {
  const pathname = usePathname();
  const smooth = !isCalmRoute(pathname);

  useEffect(() => {
    if (!smooth || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, anchors: true, autoRaf: false });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
    };
  }, [smooth]);

  // New route: jump to the top (under the curtain) and re-measure.
  useEffect(() => {
    getLenis()?.scrollTo(0, { immediate: true, force: true });
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 200);
    return () => window.clearTimeout(t);
  }, [pathname]);

  // Images and fonts change layout; ScrollTrigger needs to know.
  useEffect(() => {
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);
    document.fonts?.ready.then(refresh).catch(() => {});
    return () => window.removeEventListener("load", refresh);
  }, []);

  return null;
}
