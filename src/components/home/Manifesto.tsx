import Image from "next/image";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { getSettings } from "@/server/web/catalog";
import { ScrubText } from "./ScrubText";

/**
 * The brand story. A statement lights up word by word, the four principles sit underneath, and the real photograph of
 * the matte black cartons stands beside them.
 */
export async function Manifesto() {
  const { principles, photos } = await getSettings();
  const photo = photos.boxesTall;
  return (
    <section id="story" className="theme-bone section-y-sm relative overflow-hidden" aria-labelledby="story-title">
      <div className="page-container">
        <SectionTitle eyebrow="The house" id="story-title" title="A fragrance house for people who walk in already knowing" />
        <div className="mt-14 grid gap-14 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <ScrubText
              className="display-sm max-w-[34ch] !text-[clamp(1.5rem,2.6vw,2.2rem)] !leading-[1.25]"
              text="Concentrated extraits in matte black roll-ons, and now the whole house: flacons, faceted luxury glass, everyday eaux de toilette. Made to be noticed. Never apologetic."
              emphasis={["noticed", "apologetic"]}
            />
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5" data-reveal="stagger">
              {principles.map((p, i) => (
                <li key={p.title} className="card grid content-start gap-3 p-6 sm:p-7">
                  <span className="eyebrow tnum text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="display-sm">{p.title}</h3>
                  <p className="text-[0.95rem] leading-relaxed text-muted">{p.text}</p>
                </li>
              ))}
            </ol>
          </div>

          {photo && (
            <div className="lg:col-span-4 lg:col-start-9">
              <figure className="relative aspect-[2/3] overflow-hidden rounded-[2rem] bg-bone-deep shadow-lift ring-1 ring-fg/5 lg:sticky lg:top-28" data-reveal="clip">
                <div data-reveal-inner className="absolute inset-0">
                  <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 30vw, 90vw" className="object-cover" />
                </div>
                <figcaption className="absolute bottom-4 left-4 rounded-full bg-fg px-4 py-2 font-display text-[0.8rem] font-bold text-bg">Red Flag, on the wall</figcaption>
              </figure>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
