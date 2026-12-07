"use client";

import { AlertTriangle, Check, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/store/useUIStore";
import { TLink } from "./Transition";

const ICON = { success: Check, info: Info, error: AlertTriangle } as const;

/** Short confirmations at the bottom of the screen. Polite live region so screen readers announce them. */
export function Toaster() {
  const toasts = useUIStore((s) => s.toasts);
  const dismiss = useUIStore((s) => s.dismissToast);
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 px-4 pb-5 sm:pb-8">
      {toasts.map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div
            key={t.id}
            className={cn(
              "toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full bg-white py-2.5 pl-4 pr-2.5 text-sm shadow-lift ring-1",
              t.tone === "error" ? "ring-flag" : "ring-fg/10"
            )}
          >
            <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", t.tone === "error" ? "bg-flag/10 text-accent-text" : t.tone === "success" ? "bg-ok/12 text-ok" : "bg-fg/[0.06] text-muted")}>
              <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="flex-1 leading-snug">{t.message}</span>
            {t.action && (
              <TLink href={t.action.href} onClick={() => dismiss(t.id)} className="shrink-0 rounded-full bg-fg px-3.5 py-1.5 font-display text-xs font-bold text-bg transition-colors hover:bg-flag">
                {t.action.label}
              </TLink>
            )}
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-fg/10 hover:text-fg">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
