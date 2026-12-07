import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/Breadcrumbs";
import { cn } from "@/lib/cn";

/**
 * The top of an inner page: breadcrumbs, a label, the title and a line of intro on a soft tinted band. The band slides
 * up under the floating header (the page's top spacer is cancelled out), so the colour runs to the top of the screen,
 * and its bottom corners are rounded off into the page. `aside` sits on the right on wide screens and `children`
 * underneath (category chips, tabs). It rises in with plain CSS, so it costs no JavaScript.
 */
export function PageIntro({
  crumbs,
  eyebrow,
  title,
  intro,
  aside,
  children,
  tint,
  compact,
  className,
}: {
  crumbs?: Crumb[];
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
  /** CSS colour for the band (defaults to deeper paper) */
  tint?: string;
  /** a shorter band with a smaller title, for task pages (bag, checkout, account) */
  compact?: boolean;
  className?: string;
}) {
  return (
    <section
      className={cn("relative isolate -mt-[var(--header-h)] overflow-hidden rounded-b-[2.5rem] pt-[var(--header-h)] sm:rounded-b-[3rem]", className)}
      style={{ backgroundColor: tint ?? "var(--color-paper-deep)" }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <span className="absolute -right-28 -top-32 h-[28rem] w-[28rem] rounded-full bg-white/40" />
        <span className="absolute -right-10 -top-14 h-[17rem] w-[17rem] rounded-full bg-white/50" />
        <span className="absolute -bottom-24 left-[38%] hidden h-[14rem] w-[14rem] rounded-full bg-flag/[0.07] md:block" />
      </div>
      <div className={cn("page-container", compact ? "pb-8 pt-5 sm:pb-10 lg:pb-11" : "pb-12 pt-6 sm:pb-14 sm:pt-8 lg:pb-16")}>
        {crumbs && <Breadcrumbs crumbs={crumbs} className="rise" />}
        <div className={cn("flex flex-wrap items-end justify-between gap-x-10 gap-y-6", compact ? "mt-5" : "mt-8")}>
          <div className="min-w-0 max-w-[48rem]">
            {eyebrow && (
              <p className="eyebrow rise mb-4 flex items-center gap-3 text-muted" style={{ ["--d" as string]: "0.05s" }}>
                <span className="h-px w-8 bg-flag" aria-hidden="true" />
                {eyebrow}
              </p>
            )}
            <h1 className={cn(compact ? "display-md" : "display-lg", "rise")} style={{ ["--d" as string]: "0.12s" }}>
              {title}
            </h1>
            {intro && (
              <p className={cn("lead rise max-w-[52ch]", compact ? "mt-3" : "mt-5")} style={{ ["--d" as string]: "0.22s" }}>
                {intro}
              </p>
            )}
          </div>
          {aside && <div className="shrink-0">{aside}</div>}
        </div>
        {children && (
          <div className="rise mt-8" style={{ ["--d" as string]: "0.32s" }}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
