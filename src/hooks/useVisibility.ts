"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Two distances for one element: `near` (within `nearMargin` of the viewport: worth mounting) and `visible` (actually
 * on screen: worth rendering). Heavy canvases mount when near, render only while visible, and unmount when far away.
 */
export function useVisibility<T extends Element>(ref: RefObject<T | null>, nearMargin = "100%") {
  const [state, setState] = useState({ near: false, visible: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const near = new IntersectionObserver(([e]) => setState((s) => (s.near === e.isIntersecting ? s : { ...s, near: e.isIntersecting })), {
      rootMargin: `${nearMargin} 0px ${nearMargin} 0px`,
    });
    const vis = new IntersectionObserver(([e]) => setState((s) => (s.visible === e.isIntersecting ? s : { ...s, visible: e.isIntersecting })), {
      rootMargin: "0px",
    });
    near.observe(el);
    vis.observe(el);
    return () => {
      near.disconnect();
      vis.disconnect();
    };
  }, [ref, nearMargin]);
  return state;
}
