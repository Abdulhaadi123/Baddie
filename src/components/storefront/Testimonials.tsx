import { Quote, Star } from "lucide-react";
import { SectionTitle } from "@/components/ui/SectionTitle";

/**
 * SAMPLE COPY. These lines are placeholders written to show the layout; they are not from real customers and the
 * section says so on the page. Replace them with real, permissioned customer words (and real names) before launch.
 */
const QUOTES = [
  { quote: "Asked what I was wearing three times before dinner. Told them it was a warning.", name: "Sample customer", city: "Karachi", scent: "Red Flag" },
  { quote: "Put it on at nine. Still there at midnight, and it had not changed its mind once.", name: "Sample customer", city: "Lahore", scent: "Noir Intent" },
  { quote: "It lives in my bag now. I roll it on in the lift, on the way to the room that matters.", name: "Sample customer", city: "Islamabad", scent: "Pink Flag" },
  { quote: "Bought the discovery set to decide. Ended up ordering two of the full bottles.", name: "Sample customer", city: "Faisalabad", scent: "Velvet Riot" },
] as const;

export function Testimonials() {
  return (
    <section className="theme-white section-y-sm" aria-labelledby="words-title">
      <div className="page-container">
        <SectionTitle eyebrow="They said" id="words-title" title="Words from the room" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {QUOTES.map((q, i) => (
            <li key={i} className="flex flex-col rounded-[1.75rem] bg-bg p-7 shadow-paper ring-1 ring-fg/5">
              <Quote className="h-6 w-6 text-flag" strokeWidth={1.4} aria-hidden="true" />
              <p className="mt-4 flex gap-0.5 text-flag" aria-label="5 out of 5">
                {Array.from({ length: 5 }, (_, s) => (
                  <Star key={s} className="h-3.5 w-3.5 fill-current" strokeWidth={0} aria-hidden="true" />
                ))}
              </p>
              <blockquote className="voice mt-4 flex-1 text-[1.4rem] leading-snug">{q.quote}</blockquote>
              <p className="mt-7 border-t border-line pt-4 text-sm">
                <span className="font-semibold">{q.name}</span>
                <span className="text-muted"> · {q.city}</span>
                <span className="mt-0.5 block text-muted">on {q.scent}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="micro mt-6">Sample testimonials, shown to demonstrate the layout. Real customer reviews will replace them once the shop is live.</p>
      </div>
    </section>
  );
}
