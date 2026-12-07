"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap, SplitText } from "@/lib/gsap";
import { useUIStore } from "@/store/useUIStore";

/**
 * Scroll-reveal choreography for anything marked `data-reveal`.
 *
 *   data-reveal="up" (default) | fade | scale | clip | lines | words | chars | stagger
 *   data-reveal-delay="0.2"   data-reveal-start="top 80%"
 *
 * Content is hidden by CSS only while JS runs and motion is allowed, and a fail-safe in the boot script un-hides
 * everything if the app never starts.
 */
function reveal(el: HTMLElement): void {
  const kind = el.dataset.reveal || "up";
  const delay = parseFloat(el.dataset.revealDelay || "0");
  const trigger = { trigger: el, start: el.dataset.revealStart || "top 90%", once: true };
  const done = () => {
    el.setAttribute("data-revealed", "");
    gsap.set(el, { clearProps: "opacity,transform,clipPath" });
  };

  switch (kind) {
    case "fade":
      gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 1.2, delay, ease: "power2.out", scrollTrigger: trigger, onComplete: done });
      break;
    case "scale":
      gsap.fromTo(el, { opacity: 0, scale: 0.94, y: 24 }, { opacity: 1, scale: 1, y: 0, duration: 1.3, delay, ease: "power3.out", scrollTrigger: trigger, onComplete: done });
      break;
    case "clip": {
      gsap.set(el, { opacity: 1 });
      const inner = el.querySelector<HTMLElement>("[data-reveal-inner]");
      gsap.fromTo(el, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.3, delay, ease: "power4.inOut", scrollTrigger: trigger, onComplete: done });
      if (inner) gsap.fromTo(inner, { scale: 1.22 }, { scale: 1, duration: 1.8, delay, ease: "power3.out", scrollTrigger: trigger });
      break;
    }
    case "lines":
    case "words":
    case "chars": {
      const type = kind === "lines" ? "lines" : kind === "words" ? "lines,words" : "lines,chars";
      SplitText.create(el, {
        type,
        mask: "lines",
        linesClass: "split-line",
        autoSplit: true,
        onSplit: (self) => {
          gsap.set(el, { opacity: 1 });
          const targets = kind === "lines" ? self.lines : kind === "words" ? self.words : self.chars;
          return gsap.from(targets, {
            yPercent: kind === "chars" ? 130 : 115,
            rotate: kind === "chars" ? 6 : 0,
            duration: kind === "lines" ? 1.15 : 0.95,
            ease: "power4.out",
            stagger: kind === "lines" ? 0.09 : kind === "words" ? 0.05 : 0.018,
            delay,
            scrollTrigger: trigger,
            onComplete: () => el.setAttribute("data-revealed", ""),
          });
        },
      });
      break;
    }
    case "stagger": {
      gsap.set(el, { opacity: 1 });
      gsap.fromTo(
        Array.from(el.children),
        { opacity: 0, y: 36 },
        {
          opacity: 1, y: 0, duration: 0.95, delay, ease: "power3.out", stagger: 0.09, scrollTrigger: trigger,
          onComplete: () => {
            el.setAttribute("data-revealed", "");
            gsap.set(Array.from(el.children), { clearProps: "opacity,transform" });
          },
        }
      );
      break;
    }
    default:
      gsap.fromTo(el, { opacity: 0, y: 44 }, { opacity: 1, y: 0, duration: 1.05, delay, ease: "power3.out", scrollTrigger: trigger, onComplete: done });
  }
}

export function RevealManager() {
  const pathname = usePathname();
  const introDone = useUIStore((s) => s.introDone);

  useEffect(() => {
    if (!introDone) return;
    window.__bdReady = true;
    // the page's fail-safe (shown when nothing animates for a few seconds) must not outlive a real start
    document.documentElement.classList.remove("reveal-failsafe");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const handled = new WeakSet<Element>();

    const scan = () => {
      document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-revealed])").forEach((el) => {
        if (handled.has(el)) return;
        handled.add(el);
        if (reduce) {
          el.setAttribute("data-revealed", "");
          return;
        }
        reveal(el);
      });
      if (reduce) return;
      document.querySelectorAll<SVGElement>("[data-draw]:not([data-drawn])").forEach((svg) => {
        svg.setAttribute("data-drawn", "");
        gsap.from(svg.querySelectorAll("path"), { drawSVG: 0, duration: 1.2, ease: "power2.inOut", stagger: 0.25, scrollTrigger: { trigger: svg, start: "top 92%", once: true } });
      });
    };

    const ctx = gsap.context(scan);
    // Pick up client components that mount a moment after the route does.
    const timers = [700, 1800, 3500].map((ms) => window.setTimeout(() => ctx.add(scan), ms));
    return () => {
      timers.forEach(window.clearTimeout);
      ctx.revert();
    };
  }, [introDone, pathname]);

  return null;
}
