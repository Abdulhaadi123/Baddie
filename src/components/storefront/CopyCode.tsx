"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

/** A coupon code you can click to copy. The cart accepts it as typed. */
export function CopyCode({ code, className }: { code: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(code).catch(() => undefined);
        setDone(true);
        window.setTimeout(() => setDone(false), 1800);
      }}
      className={cn("inline-flex h-12 items-center gap-3 rounded-full border-2 border-dashed border-current px-6 font-display text-[1.02rem] font-extrabold tracking-[0.1em] transition-colors hover:bg-fg hover:text-bg", className)}
      aria-label={`Copy code ${code}`}
    >
      {code}
      {done ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{done ? "Copied" : ""}</span>
    </button>
  );
}
