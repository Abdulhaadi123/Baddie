"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * How far through a tall, sticky section the reader has scrolled (0 at its top, 1 when its last screen is
 * reached). Returned as a ref for canvases to read every frame, and written to the section's `--p` CSS variable
 * for plain CSS motion.
 */
export function useSectionProgress(ref: RefObject<HTMLElement | null>) {
  const progress = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      progress.current = p;
      el.style.setProperty("--p", p.toFixed(4));
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ref]);
  return progress;
}
