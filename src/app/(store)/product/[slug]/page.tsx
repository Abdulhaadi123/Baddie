import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TLink } from "@/components/shell/Transition";
import { NotesPyramid } from "@/components/product/NotesPyramid";
import { ProductHero } from "@/components/product/ProductHero";
import { ProductImage } from "@/components/product/ProductImage";
import { Price } from "@/components/product/Price";
import { ProductRail } from "@/components/storefront/FeaturedScroller";
import { RecentlyViewed } from "@/components/storefront/RecentlyViewed";
import { Breadcrumbs, type Crumb } from "@/components/ui/Breadcrumbs";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";
import { FAMILIES, GENDERS, unitPrice } from "@/data/catalog";
import { relatedProducts } from "@/lib/commerce/related";
import { absoluteUrl, getSiteUrl } from "@/lib/site";
import { getCatalogApi, getProductDetail } from "@/server/web/catalog";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProductDetail(slug);
  if (!p) return { title: "Fragrance not found" };
  const title = p.kind === "fragrance" ? `${p.name}, ${p.concentration}` : p.name;
  const description = `${p.tagline}. ${p.description}`.slice(0, 200);
  return {
    title,
    description,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { type: "website", title: `${title} · BADDIE`, description, url: `/product/${p.slug}`, images: p.image.src ? [{ url: p.image.src, width: p.image.w, height: p.image.h, alt: p.image.alt }] : undefined },
    twitter: { card: "summary_large_image", title: `${title} · BADDIE`, description, images: p.image.src ? [p.image.src] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const [p, catalog] = await Promise.all([getProductDetail(slug), getCatalogApi()]);
  if (!p) notFound();

  const isSet = p.kind !== "fragrance";
  const gender = GENDERS.find((g) => g.id === p.gender);
  const crumbs: Crumb[] = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    isSet
      ? { label: p.kind === "gift-set" ? "Gift sets" : "Discovery sets", href: `/collections/${p.kind === "gift-set" ? "gift-sets" : "discovery-sets"}` }
      : { label: gender?.label ?? "Fragrances", href: `/shop?gender=${p.gender}` },
    { label: p.name },
  ];
  const related = relatedProducts(p, catalog.products, 8);
  const family = FAMILIES.find((f) => f.id === p.families[0]);
  const base = getSiteUrl();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    sku: p.sku,
    brand: { "@type": "Brand", name: "BADDIE" },
    image: p.image.src ? [absoluteUrl(base, p.image.src)] : undefined,
    category: isSet ? (p.kind === "gift-set" ? "Gift set" : "Discovery set") : p.concentration,
    offers: {
      "@type": "Offer",
      url: `${base}/product/${p.slug}`,
      priceCurrency: "PKR",
      price: unitPrice(p),
      availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="page-container pb-5 pt-3 sm:pb-7">
        <Breadcrumbs crumbs={crumbs} />
      </div>
      <ProductHero detail={p} />

      {/* the notes (left out when none were entered) */}
      {!isSet && (p.notes.top.length > 0 || p.notes.heart.length > 0 || p.notes.base.length > 0) && (
        <section className="section-y-sm" aria-labelledby="notes-title">
          <div className="page-container grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
            <div>
              <p className="eyebrow mb-4 flex items-center gap-3 text-muted">
                <span className="h-px w-8 bg-flag" aria-hidden="true" />
                How it smells
              </p>
              <h2 id="notes-title" className="display-md">
                The notes, <em>in order</em>
              </h2>
              <p className="lead mt-5 max-w-[40ch]">A fragrance does not smell the same all night. This is what you meet first, what settles in after, and what is still on your skin tomorrow.</p>
              {family && (
                <div className="card mt-8 max-w-md p-5">
                  <p className="eyebrow text-muted">Family</p>
                  <p className="mt-2 font-display text-[1.1rem] font-bold">{family.name}</p>
                  <p className="micro mt-1.5 !text-[0.88rem] leading-relaxed">{family.blurb}</p>
                </div>
              )}
            </div>
            <NotesPyramid notes={p.notes} className="self-start" />
          </div>
        </section>
      )}

      {/* what is inside a set */}
      {isSet && p.contains && (
        <section className="section-y-sm" aria-labelledby="inside-title">
          <div className="page-container">
            <SectionTitle eyebrow="In the carton" id="inside-title" title={<>What is <em>inside</em></>} intro="Every fragrance in the set is a full BADDIE original. Open one to read its notes." />
            <ul className="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {p.contains.map((c) => {
                const item = catalog.byId.get(c.id);
                if (!item) return null;
                return (
                  <li key={c.id}>
                    <TLink href={`/product/${item.slug}`} className="card group block overflow-hidden">
                      <span className="relative block aspect-[4/5]" style={{ background: item.wash }}>
                        <ProductImage product={item} sizes="(min-width: 1024px) 22vw, 46vw" />
                        {c.qty > 1 && <span className="absolute right-3 top-3 rounded-full bg-fg px-2.5 py-1 font-display text-[0.72rem] font-extrabold text-bg">× {c.qty}</span>}
                      </span>
                      <span className="block p-4 sm:p-5">
                        <span className="eyebrow block text-muted">{c.size}</span>
                        <span className="display-sm mt-1.5 block underline-offset-4 group-hover:underline">{item.name}</span>
                        <span className="mt-2 block text-[0.88rem] text-muted">
                          <Price price={unitPrice(item)} size="sm" /> on its own
                        </span>
                      </span>
                    </TLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* the story */}
      <section className="section-y-sm" aria-labelledby="story-title">
        <div className="page-container">
          <div className="relative isolate overflow-hidden rounded-[2.5rem] px-6 py-14 sm:rounded-[3rem] sm:px-12 sm:py-20 lg:px-20" style={{ background: p.wash }}>
            <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[24rem] w-[24rem] rounded-full bg-white/45" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-[18rem] w-[18rem] rounded-full bg-white/30" />
            <div className={p.story ? "grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] lg:gap-20" : "grid gap-10"}>
              {p.story ? (
                <div>
                  <p className="eyebrow mb-5 flex items-center gap-3 text-muted">
                    <span className="h-px w-8 bg-flag" aria-hidden="true" />
                    The story
                  </p>
                  <h2 id="story-title" className="sr-only">
                    The story of {p.name}
                  </h2>
                  <p className="voice text-[clamp(1.7rem,3.2vw,2.7rem)] leading-[1.18] text-fg">{p.story}</p>
                </div>
              ) : (
                <h2 id="story-title" className="display-md">
                  What you get with {p.name}
                </h2>
              )}
              <ul className="grid content-start gap-4 self-end text-[1rem]">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-3.5 rounded-[1.25rem] bg-white/60 px-5 py-4 ring-1 ring-fg/5 backdrop-blur-sm">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-flag" />
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section-y-sm" aria-labelledby="related-title">
          <div className="page-container">
            <SectionTitle
              eyebrow={isSet ? "Or one at a time" : "Goes well with"}
              id="related-title"
              title={isSet ? <>More to <em>explore</em></> : <>You may also <em>like</em></>}
              actions={<ArrowLink href="/shop">Shop all</ArrowLink>}
            />
            <ProductRail products={related} label="Related fragrances" className="mt-10" />
          </div>
        </section>
      )}

      <RecentlyViewed exclude={p.id} />
    </>
  );
}
