"use client";

import { useEffect, useRef } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { useUIStore } from "@/store/useUIStore";

/**
 * The intro: the stencil wordmark rises letter by letter out of black, the red rule draws, then the whole thing lifts
 * away. It plays once per session on the home page. The boot script decides ("data-intro"), so a returning visitor
 * never sees the loader at all, and it can be skipped with a click or any key.
 */
export function Loader() {
  const { settings } = useCatalog();
  const rootRef = useRef<HTMLDivElement>(null);
  const setIntroDone = useUIStore((s) => s.setIntroDone);

  useEffect(() => {
    const root = rootRef.current;
    const finish = () => {
      try {
        sessionStorage.setItem("bd-intro", "1");
      } catch {}
      setIntroDone(true);
    };
    if (!root || document.documentElement.getAttribute("data-intro") !== "play") {
      finish();
      return;
    }

    let killed = false;
    let tl: gsap.core.Timeline | null = null;
    document.documentElement.classList.add("scroll-locked");

    void import("@/lib/gsap").then(({ gsap }) => {
      if (killed) return;
      const paths = root.querySelectorAll<SVGPathElement>("[data-letter] path");
      const rule = root.querySelector<HTMLElement>("[data-rule]");
      const tag = root.querySelector<HTMLElement>("[data-tag]");
      const count = root.querySelector<HTMLElement>("[data-count]");
      const counter = { v: 0 };

      gsap.set(paths, { y: 120 });
      gsap.set(rule, { scaleX: 0 });
      gsap.set(tag, { opacity: 0, y: 14 });

      tl = gsap.timeline({
        onComplete: () => {
          document.documentElement.classList.remove("scroll-locked");
          root.classList.add("is-done");
          finish();
        },
      });
      tl.to(paths, { y: 0, duration: 1.05, ease: "power4.out", stagger: 0.09 }, 0.15)
        .to(counter, { v: 100, duration: 1.7, ease: "power2.inOut", onUpdate: () => count && (count.textContent = String(Math.round(counter.v)).padStart(3, "0")) }, 0)
        .to(rule, { scaleX: 1, duration: 0.9, ease: "power3.inOut" }, 0.9)
        .to(tag, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 1.15)
        .to(root, { yPercent: -100, duration: 0.95, ease: "power4.inOut" }, 2.15)
        .set(root, { display: "none" });
    });

    const skip = () => tl?.progress(Math.max(tl.progress(), 0.88)).timeScale(3);
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });
    return () => {
      killed = true;
      tl?.kill();
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
      document.documentElement.classList.remove("scroll-locked");
    };
  }, [setIntroDone]);

  return (
    <div ref={rootRef} className="intro-loader" role="presentation" aria-hidden="true">
      <div className="grid w-[min(78vw,46rem)] gap-6">
        <div className="flex items-end justify-between text-fg/60">
          <span className="eyebrow">{settings.descriptor}</span>
          <span data-count className="eyebrow tnum">
            000
          </span>
        </div>
        <Wordmark label={null} className="w-full text-fg" />
        <div data-rule className="h-px origin-left bg-flag" />
        <p data-tag className="eyebrow text-center text-fg/70">
          {settings.tagline}
        </p>
      </div>
    </div>
  );
}
