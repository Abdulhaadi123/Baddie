"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Quantity control: a soft pill with large touch targets. */
export function QtyStepper({
  value, onChange, min = 1, max = 10, label = "Quantity", size = "md", className,
}: { value: number; onChange: (n: number) => void; min?: number; max?: number; label?: string; size?: "sm" | "md"; className?: string }) {
  const dim = size === "sm" ? "h-9 w-9" : "h-12 w-12";
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-stretch rounded-full bg-surface ring-1 ring-fg/15", className)}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Decrease ${label.toLowerCase()}`} className={cn("grid place-items-center rounded-full transition-colors hover:bg-fg/10 disabled:opacity-35", dim)}>
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <output aria-live="polite" className={cn("tnum grid min-w-10 place-items-center text-center text-sm font-semibold", size === "sm" ? "h-9" : "h-12")}>
        {value}
      </output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Increase ${label.toLowerCase()}`} className={cn("grid place-items-center rounded-full transition-colors hover:bg-fg/10 disabled:opacity-35", dim)}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
