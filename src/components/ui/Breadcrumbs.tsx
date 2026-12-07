import { TLink } from "@/components/shell/Transition";
import { cn } from "@/lib/cn";

export interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({ crumbs, className }: { crumbs: Crumb[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("text-[0.88rem] text-muted", className)}>
      <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-2.5">
              {c.href && !last ? (
                <TLink href={c.href} className="underline-offset-4 transition-colors hover:text-fg hover:underline">
                  {c.label}
                </TLink>
              ) : (
                <span className={last ? "font-semibold text-fg" : undefined} aria-current={last ? "page" : undefined}>
                  {c.label}
                </span>
              )}
              {!last && <span aria-hidden="true">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
