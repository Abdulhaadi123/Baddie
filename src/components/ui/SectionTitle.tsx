import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { TLink } from "@/components/shell/Transition";
import { cn } from "@/lib/cn";

/**
 * The heading of a shopping section: a small label, a title, an optional intro and an action on the right (it wraps
 * under the title on narrow screens). Plain and fast: no scroll animation, so the store never waits on it.
 */
export function SectionTitle({
  eyebrow,
  title,
  id,
  intro,
  actions,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  /** id of the <h2>, for aria-labelledby on the section */
  id?: string;
  intro?: ReactNode;
  actions?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-5", align === "center" && "flex-col items-center text-center", className)}>
      <div className="min-w-0 max-w-[46rem]">
        {eyebrow && (
          <p className={cn("eyebrow mb-4 flex items-center gap-3 text-muted", align === "center" && "justify-center")}>
            <span className="h-px w-8 bg-flag" aria-hidden="true" />
            {eyebrow}
          </p>
        )}
        <h2 id={id} className="display-md">
          {title}
        </h2>
        {intro && <p className={cn("lead mt-4 max-w-[54ch]", align === "center" && "mx-auto")}>{intro}</p>}
      </div>
      {actions && <div className="shrink-0 pb-1.5">{actions}</div>}
    </header>
  );
}

/** "Shop everything →": the small action link that sits on the right of a section title. */
export function ArrowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <TLink href={href} className={cn("group inline-flex h-11 items-center gap-2 rounded-full px-5 font-display text-[0.92rem] font-bold ring-2 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg", className)}>
      {children}
      <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden="true" />
    </TLink>
  );
}
