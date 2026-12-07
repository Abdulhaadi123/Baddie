import { ArrowRight } from "lucide-react";
import { Pennant } from "@/components/ui/Pennant";
import { NewsletterForm } from "@/components/shell/NewsletterForm";
import { Button } from "@/components/ui/Button";

/** The last thing on the home page: the line, two buttons and the newsletter. */
export function Finale() {
  return (
    <section className="theme-bone relative overflow-hidden section-y" aria-labelledby="finale-title">
      <div className="warm-glow absolute inset-0" aria-hidden="true" />
      <div className="page-container relative grid items-end gap-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="eyebrow flex items-center gap-3 text-muted">
            <Pennant className="h-3 w-auto text-flag" /> Ready when you are
          </p>
          <h2 id="finale-title" className="display-xl mt-6">
            Wear the <em className="text-flag">warning.</em>
          </h2>
          <p className="lead mt-6 max-w-[44ch]">Pick one, roll it on, and let the room do the rest. Cash on delivery across Pakistan, and seven days to change your mind.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button href="/shop" variant="solid" size="lg" icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>Shop all fragrances</Button>
            <Button href="/unbox" variant="ghost" size="lg">Open the box</Button>
          </div>
        </div>
        <div className="lg:col-span-4 lg:col-start-9">
          <p className="eyebrow text-muted">Be first to the next flag</p>
          <p className="display-sm mt-3">New releases, restocks and small-batch drops. No spam.</p>
          <div className="mt-6"><NewsletterForm id="finale-newsletter" /></div>
        </div>
      </div>
    </section>
  );
}
