import type { Metadata } from "next";
import type { ProductSummary } from "@/data/catalog";
import { getSiteUrl } from "@/lib/site";
import { sortProducts } from "@/lib/commerce/filters";
import { HomeHero } from "@/components/home/HomeHero";
import { Manifesto } from "@/components/home/Manifesto";
import { DiscoveryQuiz } from "@/components/home/DiscoveryQuiz";
import { EmptyShop } from "@/components/storefront/EmptyShop";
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
import { getCatalogApi, getSettings } from "@/server/web/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const { name, description } = await getSettings();
  return { title: { absolute: `${name} · Women’s, men’s & unisex perfumes in Pakistan` }, description, alternates: { canonical: "/" } };
}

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

export default async function HomePage() {
  const catalog = await getCatalogApi();
  const PRODUCTS = catalog.products;
  const popular = sortProducts(PRODUCTS.filter((p) => p.kind === "fragrance"), "popular");
  // the owner picks this row in Settings; whatever is off sale is skipped and the row is topped up from the popular list
  const favourites = take(catalog.pick(catalog.settings.homeFeaturedIds), popular, 8);
  const tabs: ProductTab[] = [
    { id: "best", label: "Best sellers", href: "/shop?list=best", products: take(popular.filter((p) => p.isBestseller), popular) },
    { id: "new", label: "New arrivals", href: "/shop?list=new", products: take(sortProducts(PRODUCTS.filter((p) => p.isNew), "newest"), sortProducts(PRODUCTS, "newest")) },
    { id: "trending", label: "Trending", href: "/shop?list=trending", products: take(sortProducts(PRODUCTS.filter((p) => p.isTrending), "popular"), popular) },
  ];
  const site = getSiteUrl();
  const hero = catalog.hero;
  if (!hero) return <EmptyShop />;
  const heroPicks = popular.filter((p) => p.id !== hero.id && p.stock > 0).slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: catalog.settings.name, url: site, description: catalog.settings.description },
      {
        "@type": "WebSite",
        name: catalog.settings.name,
        url: site,
        potentialAction: { "@type": "SearchAction", target: `${site}/shop?q={search_term_string}`, "query-input": "required name=search_term_string" },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <HomeHero hero={hero} picks={heroPicks} />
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
