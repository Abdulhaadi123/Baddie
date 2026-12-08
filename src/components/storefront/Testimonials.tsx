import { Quote, Star } from "lucide-react";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { getTestimonials } from "@/server/web/catalog";

/**
 * The words on the home page come from the database (admin panel → Content → Testimonials). Anything marked as a sample
 * says so on the page, and the section disappears when nothing is published.
 */
export async function Testimonials() {
  const quotes = await getTestimonials();
  if (quotes.length === 0) return null;
  const sample = quotes.some((q) => q.isSample);
  return (
    <section className="theme-white section-y-sm" aria-labelledby="words-title">
      <div className="page-container">
        <SectionTitle eyebrow="They said" id="words-title" title="Words from the room" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {quotes.slice(0, 8).map((q) => (
            <li key={q.id} className="flex flex-col rounded-[1.75rem] bg-bg p-7 shadow-paper ring-1 ring-fg/5">
              <Quote className="h-6 w-6 text-flag" strokeWidth={1.4} aria-hidden="true" />
              <p className="mt-4 flex gap-0.5 text-flag" aria-label="5 out of 5">
                {Array.from({ length: 5 }, (_, s) => (
                  <Star key={s} className="h-3.5 w-3.5 fill-current" strokeWidth={0} aria-hidden="true" />
                ))}
              </p>
              <blockquote className="voice mt-4 flex-1 text-[1.4rem] leading-snug">{q.quote}</blockquote>
              <p className="mt-7 border-t border-line pt-4 text-sm">
                <span className="font-semibold">{q.name}</span>
                {q.city && <span className="text-muted"> · {q.city}</span>}
                {q.scent && <span className="mt-0.5 block text-muted">on {q.scent}</span>}
              </p>
            </li>
          ))}
        </ul>
        {sample && <p className="micro mt-6">Sample testimonials, shown to demonstrate the layout. Real customer reviews will replace them once the shop is live.</p>}
      </div>
    </section>
  );
}
