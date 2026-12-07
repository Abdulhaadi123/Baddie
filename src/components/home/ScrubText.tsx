"use client";

import { useRef } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/cn";

/**
 * A statement whose words light up one by one as you scroll through it. With reduced motion (or no JS) every word is
 * simply fully visible.
 */
export function ScrubText({ text, className, emphasis = [] }: { text: string; className?: string; emphasis?: string[] }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const targets = el.querySelectorAll("[data-w]");
      gsap.fromTo(
        targets,
        { opacity: 0.16 },
        { opacity: 1, ease: "none", stagger: 0.12, scrollTrigger: { trigger: el, start: "top 82%", end: "bottom 48%", scrub: 0.6 } }
      );
    },
    { scope: ref }
  );

  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => {
        const clean = w.replace(/[.,]/g, "").toLowerCase();
        return (
          <span key={`${w}-${i}`} data-w className={cn("inline-block", emphasis.includes(clean) && "italic text-accent-text")}>
            {w}
            {i < words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </p>
  );
}
