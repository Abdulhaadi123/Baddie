import type { Metadata } from "next";
import { getCatalog } from "@/server/web/catalog";
import { PageIntro } from "@/components/shop/PageIntro";
import { ShopClient } from "@/components/shop/ShopClient";
import { TLink } from "@/components/shell/Transition";

export const metadata: Metadata = {
  title: "Shop all fragrances",
  description: "Women’s, men’s and unisex perfumes: extrait de parfum, eau de parfum and eau de toilette, plus gift sets and discovery sets. Cash on delivery across Pakistan.",
  alternates: { canonical: "/shop" },
};

export default async function ShopPage() {
  const { categories } = await getCatalog();
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Shop" }]}
        eyebrow="The full house"
        title="All fragrances"
        intro="Roll-ons, flacons and faceted glass, for women, men and everyone. Filter by who it is for, how strong it is, or which note you reach for."
      >
        <ul className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0" aria-label="Categories">
          {categories.map((c) => (
            <li key={c.id} className="shrink-0">
              <TLink href={c.href} className="inline-flex h-10 items-center rounded-full bg-surface px-4 font-display text-[0.88rem] font-bold ring-1 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                {c.name}
              </TLink>
            </li>
          ))}
        </ul>
      </PageIntro>
      <ShopClient />
    </>
  );
}
