import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductImage } from "@/components/product/ProductImage";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { ShopClient } from "@/components/shop/ShopClient";
import { COLLECTIONS, PRODUCT_BY_ID, collectionById } from "@/data/catalog";

type Params = { id: string };

export const dynamicParams = false;
export function generateStaticParams(): Params[] {
  return COLLECTIONS.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const c = collectionById(id);
  if (!c) return { title: "Collection not found" };
  return { title: c.name, description: `${c.tagline} ${c.blurb}`, alternates: { canonical: `/collections/${c.id}` } };
}

export default async function CollectionPage({ params }: { params: Promise<Params> }) {
  const { id } = await params;
  const c = collectionById(id);
  if (!c) notFound();
  const cover = PRODUCT_BY_ID[c.cover];
  const others = COLLECTIONS.filter((x) => x.id !== c.id);

  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Collections", href: "/collections" }, { label: c.name }]}
        eyebrow={`${c.productIds.length} products`}
        title={c.name}
        intro={
          <>
            <span className="voice text-[1.25em]">{c.tagline}</span> {c.blurb}
          </>
        }
        tint={c.wash}
        aside={
          cover ? (
            <div className="relative hidden aspect-[3/4] w-[13rem] overflow-hidden rounded-[2rem] shadow-lift ring-4 ring-white/60 lg:block" style={{ background: cover.wash }}>
              <ProductImage product={cover} priority sizes="208px" />
            </div>
          ) : null
        }
      >
        <nav aria-label="Other collections">
          <ul className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {others.map((o) => (
              <li key={o.id} className="shrink-0">
                <TLink href={`/collections/${o.id}`} className="inline-flex h-10 items-center rounded-full bg-white/80 px-4 font-display text-[0.88rem] font-bold ring-1 ring-fg/15 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
                  {o.name}
                </TLink>
              </li>
            ))}
          </ul>
        </nav>
      </PageIntro>
      <ShopClient lockedCollection={c.id} heading={c.name} />
    </>
  );
}
