import type { NotePyramid } from "@/data/catalog";
import { cn } from "@/lib/cn";

const TIERS = [
  { key: "top", label: "Top", when: "First 15 minutes" },
  { key: "heart", label: "Heart", when: "Two to four hours" },
  { key: "base", label: "Base", when: "The rest of the night" },
] as const;

/**
 * The fragrance pyramid as three ruled rows: when each layer shows up, and what is in it. `compact` drops the timing
 * for small spaces.
 */
export function NotesPyramid({ notes, compact = false, className }: { notes: NotePyramid; compact?: boolean; className?: string }) {
  return (
    <dl className={cn("border-t border-line", className)}>
      {TIERS.map((t) => (
        <div
          key={t.key}
          className={cn(
            "grid items-baseline gap-x-5 border-b border-line",
            compact ? "grid-cols-[4.25rem_minmax(0,1fr)] py-3.5" : "grid-cols-[5.5rem_minmax(0,1fr)] py-4 sm:grid-cols-[8rem_minmax(0,1fr)]"
          )}
        >
          <dt>
            <span className="eyebrow">{t.label}</span>
            {!compact && <span className="micro mt-1 hidden sm:block">{t.when}</span>}
          </dt>
          <dd className={cn("display-sm leading-snug", compact ? "!text-[1.1rem]" : "!text-[1.25rem]")}>
            {notes[t.key].map((n, i) => (
              <span key={n}>
                {i > 0 && <span className="px-2 text-flag" aria-hidden="true">·</span>}
                {n}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
