import type { Metadata } from "next";
import Image from "next/image";
import { ArrowRight, Box, Sparkles } from "lucide-react";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { LINES } from "@/data/catalog";
import { getCatalog, getSettings } from "@/server/web/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const { name, description } = await getSettings();
  return { title: "Our story", description: description || `${name}: our story.`, alternates: { canonical: "/about" } };
}

const spell = (n: number) => (["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"][n] ?? String(n));

export default async function AboutPage() {
  const { products, settings } = await getCatalog();
  const { boxesTall, vialInHands, boxesWide } = settings.photos;
  const stats = [
    { value: products.length, label: "Fragrances and sets" },
    { value: LINES.length, label: "Collections" },
    { value: settings.returnWindowDays, label: "Days to change your mind" },
  ];
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Our story" }]}
        eyebrow="The house"
        title={<>Made to be <em>noticed</em></>}
        intro={settings.description}
      />

      <section className="section-y-sm" aria-labelledby="story-h">
        <div className="page-container grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {boxesTall && (
            <figure className="relative lg:col-span-5">
              <div className="relative aspect-[2/3] overflow-hidden rounded-[2rem] bg-paper-deep shadow-lift ring-1 ring-fg/5">
                <Image src={boxesTall.src} alt={boxesTall.alt} fill sizes="(min-width: 1024px) 40vw, 92vw" loading="eager" className="object-cover" />
              </div>
              {vialInHands && (
                <div className="absolute -bottom-6 -right-2 hidden w-[38%] overflow-hidden rounded-[1.5rem] shadow-lift ring-4 ring-bg sm:block lg:-right-8">
                  <div className="relative aspect-[2/3]">
                    <Image src={vialInHands.src} alt={vialInHands.alt} fill sizes="22vw" className="object-cover" />
                  </div>
                </div>
              )}
            </figure>
          )}
          <div className="lg:col-span-6 lg:col-start-7">
            <SectionTitle eyebrow="Our story" id="story-h" title={<>Walk in <em>already knowing</em></>} />
            <div className="mt-8 grid max-w-[54ch] gap-5 text-[1.05rem] leading-[1.8] text-fg/80">
              <p>
                {settings.name} began with concentrated extraits in matte black roll-ons: small enough for a pocket, strong enough to write the first line of every entrance. “{settings.tagline.replace(/\.$/, "")}” is not a slogan so much as a promise about how it feels to wear one.
              </p>
              <p>
                Today the house is bigger. Glass flacons with a black stencil label, faceted luxury bottles with a gold crown, daylight eaux de toilette in tall glass columns, and sets for giving or trying. The packaging stays quiet so the scent can be loud.
              </p>
              <p>Everything is built the same way: amber and vanilla and smoke at the base, a flash of red where it matters, and no apologies in between.</p>
            </div>
            <div className="mt-9 flex flex-wrap gap-3">
              <TLink href="/shop" className="btn btn-solid btn-lg">
                Shop all fragrances <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </TLink>
              <TLink href="/unbox" className="btn btn-ghost btn-lg">
                <Box className="h-4 w-4" aria-hidden="true" /> Open the box
              </TLink>
            </div>
            <dl className="mt-12 grid grid-cols-3 gap-3 sm:gap-4">
              {stats.map((s) => (
                <div key={s.label} className="rounded-[1.5rem] bg-surface p-4 text-center shadow-paper ring-1 ring-fg/5 sm:p-6">
                  <dd className="tnum font-display text-[2rem] font-extrabold leading-none sm:text-[2.6rem]">{s.value}</dd>
                  <dt className="micro mt-2.5 leading-snug">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {settings.principles.length > 0 && (
      <section className="section-y-sm" aria-labelledby="principles-h">
        <div className="page-container">
          <SectionTitle eyebrow="What we stand for" id="principles-h" title={settings.principles.length === 1 ? "The rule we do not break" : `${spell(settings.principles.length)} rules we do not break`} />
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {settings.principles.map((p, i) => (
              <li key={p.title} className="card grid content-start gap-3 p-7">
                <span className="eyebrow tnum text-accent-text">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="display-sm">{p.title}</h3>
                <p className="text-[0.95rem] leading-relaxed text-muted">{p.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      )}

      <section className="section-y-sm" aria-labelledby="house-h">
        <div className="page-container">
          <SectionTitle eyebrow="The house today" id="house-h" title="Five ways to wear it" intro="Each collection has its own bottle, so you can tell them apart across a room." />
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {LINES.map((l) => {
              const count = products.filter((p) => p.line === l.id).length;
              return (
                <li key={l.id} className="card flex flex-col p-6">
                  <Sparkles className="h-5 w-5 text-flag" strokeWidth={1.6} aria-hidden="true" />
                  <h3 className="display-sm mt-5">{l.name}</h3>
                  <p className="mt-3 flex-1 text-[0.92rem] leading-relaxed text-muted">{l.blurb}</p>
                  <p className="micro mt-6">
                    {count} {count === 1 ? "product" : "products"} · {l.format}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="section-y-sm" aria-labelledby="box-h">
        <div className="page-container">
          <div className="grid items-center gap-10 overflow-hidden rounded-[2rem] bg-paper-deep p-6 sm:rounded-[2.5rem] sm:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14">
            <div>
              <p className="eyebrow flex items-center gap-3 text-muted">
                <span className="h-px w-8 bg-flag" aria-hidden="true" /> The carton
              </p>
              <h2 id="box-h" className="display-md mt-5">
                Black, cream, and one <em className="text-flag">warning</em>.
              </h2>
              <p className="mt-5 max-w-[48ch] text-[1.02rem] leading-[1.8] text-fg/80">
                Every order arrives in a matte black carton with the BADDIE wordmark stencilled in cream. Lift the lid slowly: the fragrance is waiting inside. You can try it before you buy, in 3D.
              </p>
              <TLink href="/unbox" className="btn btn-solid btn-lg mt-8">
                Open the box in 3D <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </TLink>
            </div>
            {boxesWide && (
              <div className="relative aspect-[854/591] overflow-hidden rounded-[1.5rem] shadow-lift ring-1 ring-fg/5">
                <Image src={boxesWide.src} alt={boxesWide.alt} fill sizes="(min-width: 1024px) 45vw, 92vw" className="object-cover" />
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
