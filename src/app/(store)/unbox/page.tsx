import type { Metadata } from "next";
import { Suspense } from "react";
import { TLink } from "@/components/shell/Transition";
import { UnboxFromQuery } from "@/components/unbox/UnboxFromQuery";
import { SectionTitle } from "@/components/ui/SectionTitle";

export const metadata: Metadata = {
  title: "The Unboxing",
  description: "Open a BADDIE box in 3D. Watch the lid lift, the bottle rise, then turn it in your hands and take it home.",
};

const IN_THE_BOX = [
  { n: "01", title: "The carton", text: "Matte black, with the BADDIE stencil across the lid. It is the first thing anyone sees, so it does not whisper." },
  { n: "02", title: "The bottle", text: "A roll-on, a flacon or faceted glass: each fragrance has its own bottle, drawn to match what is inside and finished with a polished cap." },
  { n: "03", title: "The warning", text: "Red print on black. The name of the fragrance, the concentration and the flag you are about to wear." },
] as const;

export default function UnboxPage() {
  return (
    <>
      <Suspense fallback={<div className="h-svh bg-[#f1ece1]" aria-hidden="true" />}>
        <UnboxFromQuery />
      </Suspense>

      <section className="theme-bone section-y">
        <div className="page-container">
          <SectionTitle
            eyebrow="In the carton"
            id="carton-title"
            title="Everything you need, nothing you don’t."
            intro="The film above is a 3D rendering made for this site. The carton and the prints follow our product photography; the lining and the cradle inside are illustrated, and the packaging you receive may differ in small ways."
          />
          <ol className="mt-12 grid gap-4 md:grid-cols-3 md:gap-5" data-reveal="stagger">
            {IN_THE_BOX.map((i) => (
              <li key={i.n} className="card grid content-start gap-3 p-7">
                <span className="eyebrow tnum text-accent-text">{i.n}</span>
                <h3 className="display-sm">{i.title}</h3>
                <p className="text-[0.95rem] leading-relaxed text-muted">{i.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-wrap items-center gap-3">
            <TLink href="/shop" className="btn btn-solid btn-lg">
              Shop the collection
            </TLink>
            <TLink href="/product/red-flag" className="btn btn-ghost btn-lg">
              Meet Red Flag
            </TLink>
          </div>
        </div>
      </section>
    </>
  );
}
