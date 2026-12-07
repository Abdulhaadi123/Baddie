"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isCalmRoute } from "@/data/nav";
import { useFinePointer, useReducedMotion } from "@/hooks/useMediaQuery";

const INTERACTIVE = "a[href], button, summary, [role='button'], label[for], select";

/**
 * A soft ring that trails the pointer on desktop. It grows over links and shows a word over anything marked
 * `data-cursor="Word"`. It is skipped on touch devices, for reduced motion, and on the calm pages (bag, checkout,
 * account) where people are filling in forms.
 */
export function Cursor() {
  const pathname = usePathname();
  const fine = useFinePointer();
  const reduce = useReducedMotion();
  const enabled = fine && !reduce && !isCalmRoute(pathname);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    if (!enabled || !ring) return;
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, shown = false;

    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!shown) {
        shown = true;
        rx = x;
        ry = y;
        ring.style.opacity = "1";
      }
    };
    const over = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      const labelled = t?.closest<HTMLElement>("[data-cursor]");
      if (labelled?.dataset.cursor) {
        if (labelRef.current) labelRef.current.textContent = labelled.dataset.cursor;
        ring.dataset.state = "label";
      } else if (t?.closest(INTERACTIVE)) ring.dataset.state = "link";
      else ring.dataset.state = "idle";
    };
    const leave = () => {
      shown = false;
      ring.style.opacity = "0";
    };
    const tick = () => {
      rx += (x - rx) * 0.2;
      ry += (y - ry) * 0.2;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerover", over, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerover", over);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div ref={ringRef} className="cursor-ring" data-state="idle" aria-hidden="true" style={{ opacity: 0 }}>
      <span ref={labelRef} />
    </div>
  );
}
