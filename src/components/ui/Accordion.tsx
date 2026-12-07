import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A quiet disclosure row built on <details>: works without JavaScript. */
export function Accordion({ title, children, defaultOpen = false, className }: { title: string; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details className={cn("accordion", className)} open={defaultOpen}>
      <summary>
        <span>{title}</span>
        <span className="plus" aria-hidden="true" />
      </summary>
      <div className="accordion-body">{children}</div>
    </details>
  );
}
