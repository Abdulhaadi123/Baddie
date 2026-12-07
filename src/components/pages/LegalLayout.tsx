import type { ReactNode } from "react";
import { Notice } from "@/components/ui/Form";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** Long-form copy: gentle spacing for paragraphs, lists and links, without pulling in a typography plugin. */
export const PROSE =
  "text-[1rem] leading-[1.8] text-fg/85 [&_a]:font-semibold [&_a]:text-fg [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_p+p]:mt-4 [&_p]:mt-0 [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6";

/**
 * A policy page: a sticky "on this page" list on wide screens and the numbered sections in a single card.
 * `sample` adds the template-text warning, used for every policy until a lawyer has reviewed it.
 */
export function LegalLayout({ sections, updated, sample = true, children }: { sections: LegalSection[]; updated: string; sample?: boolean; children?: ReactNode }) {
  return (
    <div className="page-container pb-16 pt-8 lg:pb-24">
     <div className="mx-auto grid max-w-[68rem] items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
      <nav aria-label="On this page" className="hidden lg:sticky lg:top-[calc(var(--header-h)+0.75rem)] lg:block">
        <div className="card p-3">
          <p className="eyebrow p-3 pb-2 text-muted">On this page</p>
          <ol className="grid gap-0.5">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex gap-3 rounded-xl px-3 py-2.5 text-[0.9rem] leading-snug transition-colors hover:bg-fg/[0.06]">
                  <span className="tnum text-muted">{String(i + 1).padStart(2, "0")}</span>
                  <span className="font-display font-semibold">{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      </nav>
      <div className="min-w-0 space-y-5">
        {sample && (
          <Notice tone="warning">
            <strong className="font-semibold">Template text.</strong> This page shows how the policy will look. It is not legal advice and the details are placeholders: have a lawyer review and complete it before the shop goes live.
          </Notice>
        )}
        {children}
        <article className="card p-6 sm:p-10">
          <p className="micro">Last updated {updated}</p>
          <div className="mt-8 grid gap-12">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-[calc(var(--header-h)+1.5rem)]">
                <h2 id={`${s.id}-h`} className="display-sm flex items-baseline gap-4">
                  <span className="tnum text-[0.9rem] font-bold text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className={`mt-5 ${PROSE}`}>{s.body}</div>
              </section>
            ))}
          </div>
        </article>
      </div>
     </div>
    </div>
  );
}
