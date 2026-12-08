import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { cn } from "@/lib/cn";
import { socialLinks, type SitePhoto } from "@/lib/store-settings";
import { getCatalogApi } from "@/server/web/catalog";

function Tile({ photo, className, sizes, tag }: { photo: SitePhoto; className?: string; sizes: string; tag: string }) {
  return (
    <figure className={cn("group relative overflow-hidden rounded-[1.75rem] bg-surface-2 shadow-paper ring-1 ring-fg/5 sm:rounded-[2rem]", className)} data-reveal="clip">
      <div data-reveal-inner className="absolute inset-0">
        <Image src={photo.src} alt={photo.alt} fill sizes={sizes} className="object-cover transition-transform duration-[1400ms] [transition-timing-function:var(--ease-out-expo)] group-hover:scale-[1.06]" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-700 group-hover:opacity-100" />
      <figcaption className="absolute bottom-4 left-4 translate-y-2 rounded-full bg-white/95 px-4 py-2 font-display text-[0.8rem] font-bold opacity-0 shadow-paper transition-all duration-700 group-hover:translate-y-0 group-hover:opacity-100">{tag}</figcaption>
    </figure>
  );
}

/** The BADDIE look, as a collage of the supplied photography. Follow links appear only once real profile URLs exist. */
export async function SocialShowcase() {
  const { settings } = await getCatalogApi();
  const socials = socialLinks(settings);
  const { boxesWide, boxInHands, vialInHands, vialAtTable, boxesTall } = settings.photos;
  // a shop without photographs yet leaves the collage out rather than showing empty frames
  if (![boxesWide, boxInHands, vialInHands, vialAtTable, boxesTall].some(Boolean)) return null;
  return (
    <section className="section-y-sm" aria-labelledby="social-title">
      <div className="page-container">
        <SectionTitle
          eyebrow="On the street"
          id="social-title"
          title="In the light, on you"
          actions={
            socials.length > 0 ? (
              <ul className="flex flex-wrap gap-3">
                {socials.map((s) => (
                  <li key={s.id}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                      {s.label} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-full bg-surface-2 px-5 py-3 font-display text-sm font-bold">Tag your look #WearTheWarning</p>
            )
          }
        />

        <div className="mt-12 grid grid-cols-12 gap-3 sm:gap-5">
          {boxesWide && <Tile photo={boxesWide} tag="Golden hour" sizes="(min-width: 1024px) 52vw, 100vw" className="col-span-12 aspect-[854/591] lg:col-span-7" />}
          {boxInHands && <Tile photo={boxInHands} tag="The box" sizes="(min-width: 1024px) 22vw, 50vw" className="col-span-6 aspect-[2/3] lg:col-span-3 lg:-mt-10" />}
          {vialInHands && <Tile photo={vialInHands} tag="The roll-on" sizes="(min-width: 1024px) 20vw, 50vw" className="col-span-6 aspect-[2/3] lg:col-span-2 lg:mt-14" />}
          {vialAtTable && <Tile photo={vialAtTable} tag="Café, 4 pm" sizes="(min-width: 1024px) 30vw, 50vw" className="col-span-6 aspect-[2/3] lg:col-span-4 lg:col-start-2 lg:-mt-6" />}
          {boxesTall && <Tile photo={boxesTall} tag="Against the wall" sizes="(min-width: 1024px) 30vw, 50vw" className="col-span-6 aspect-[2/3] lg:col-span-4 lg:col-start-7 lg:mt-12" />}
        </div>
      </div>
    </section>
  );
}
