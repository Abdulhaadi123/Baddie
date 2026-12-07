import type { Metadata } from "next";
import { PRODUCTS, PRODUCT_BY_ID, type ProductSummary } from "@/data/catalog";
import { BRAND } from "@/data/brand";
import { getSiteUrl } from "@/lib/site";
import { sortProducts } from "@/lib/commerce/filters";
import { HomeHero } from "@/components/home/HomeHero";
import { Manifesto } from "@/components/home/Manifesto";
import { DiscoveryQuiz } from "@/components/home/DiscoveryQuiz";
import { SocialShowcase } from "@/components/home/SocialShowcase";
import { CategoryGrid } from "@/components/storefront/CategoryGrid";
import { CollectionsBlock } from "@/components/storefront/CollectionsBlock";
import { FeaturedScroller } from "@/components/storefront/FeaturedScroller";
import { Finale } from "@/components/storefront/Finale";
import { GenderTiles } from "@/components/storefront/GenderTiles";
import { GiftingBlock } from "@/components/storefront/GiftingBlock";
import { HomeBento } from "@/components/storefront/HomeBento";
import { HomeProductTabs, type ProductTab } from "@/components/storefront/HomeProductTabs";
import { OffersBlock } from "@/components/storefront/OffersBlock";
import { PerfumeShowcase } from "@/components/storefront/PerfumeShowcase";
import { RecentlyViewed } from "@/components/storefront/RecentlyViewed";
import { Testimonials } from "@/components/storefront/Testimonials";
import { TrustBar } from "@/components/storefront/TrustBar";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { UnboxingExperience } from "@/components/unbox/UnboxingExperience";

export const metadata: Metadata = {
  title: { absolute: "BADDIE · Women’s, men’s & unisex perfumes in Pakistan" },
  description: BRAND.description,
  alternates: { canonical: "/" },
};

/** Take the first `n` of `primary`, then top up from `fallback` so a group is never short. */
function take(primary: ProductSummary[], fallback: ProductSummary[], n = 8): ProductSummary[] {
  const seen = new Set<string>();
  const out: ProductSummary[] = [];
  for (const p of [...primary, ...fallback]) {
    if (p.stock <= 0 || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
    if (out.length === n) break;
  }
  return out;
}

/** Hand-picked for the sideways-scrolling row: one from every corner of the house. */
const FAVOURITES = ["red-flag", "velvet-crown", "noir-intent", "sweet-trouble", "cold-shoulder", "gilded-rebel", "citrus-riot", "pearl-menace"];

export default function HomePage() {
  const popular = sortProducts(PRODUCTS.filter((p) => p.kind === "fragrance"), "popular");
  const favourites = take(FAVOURITES.map((id) => PRODUCT_BY_ID[id]).filter(Boolean), popular, 8);
  const tabs: ProductTab[] = [
    { id: "best", label: "Best sellers", href: "/shop?list=best", products: take(popular.filter((p) => p.isBestseller), popular) },
    { id: "new", label: "New arrivals", href: "/shop?list=new", products: take(sortProducts(PRODUCTS.filter((p) => p.isNew), "newest"), sortProducts(PRODUCTS, "newest")) },
    { id: "trending", label: "Trending", href: "/shop?list=trending", products: take(sortProducts(PRODUCTS.filter((p) => p.isTrending), "popular"), popular) },
  ];
  const site = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: BRAND.name, url: site, description: BRAND.description },
      {
        "@type": "WebSite",
        name: BRAND.name,
        url: site,
        potentialAction: { "@type": "SearchAction", target: `${site}/shop?q={search_term_string}`, "query-input": "required name=search_term_string" },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <HomeHero />
      <TrustBar />
      <HomeBento />
      <FeaturedScroller products={favourites} eyebrow="House favourites" title="The ones worth the scroll" href="/shop" hrefLabel="Shop everything" />
      <CategoryGrid />
      <section className="section-y-sm" aria-labelledby="best-title">
        <div className="page-container">
          <SectionTitle eyebrow="Shop our favourites" id="best-title" title="What everyone is wearing" className="mb-10" />
          <HomeProductTabs tabs={tabs} />
        </div>
      </section>
      <div id="unbox" className="border-y border-line">
        <UnboxingExperience />
      </div>
      <PerfumeShowcase />
      <GenderTiles />
      <DiscoveryQuiz />
      <OffersBlock />
      <CollectionsBlock />
      <GiftingBlock />
      <Manifesto />
      <Testimonials />
      <SocialShowcase />
      <RecentlyViewed className="theme-white" />
      <Finale />
    </>
  );
}
