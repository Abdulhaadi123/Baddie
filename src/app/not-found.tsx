import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { CatalogProvider } from "@/components/catalog/CatalogProvider";
import { Shell } from "@/components/shell/Shell";
import { getCatalog } from "@/server/web/catalog";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

const WAYS = [
  { href: "/shop?gender=women", label: "Women" },
  { href: "/shop?gender=men", label: "Men" },
  { href: "/shop?gender=unisex", label: "Unisex" },
  { href: "/shop?list=best", label: "Best sellers" },
  { href: "/shop?list=new", label: "New arrivals" },
  { href: "/collections", label: "Collections" },
];

/** Unknown addresses end up here: the shop is still wrapped around it, so there is always a way back. */
export default async function NotFound() {
  const catalog = await getCatalog();
  return (
    <CatalogProvider catalog={catalog}>
    <Shell>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Not found" }]} eyebrow="Error 404" title={<>Page not <em>found</em></>} />
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<Compass strokeWidth={1.4} />} title="That page has wandered off" text="The link may be old, or the address mistyped. Pick up the trail from one of these.">
          <TLink href="/" className="btn btn-solid btn-lg">
            Back to home
          </TLink>
          <TLink href="/shop" className="btn btn-ghost btn-lg">
            Shop all fragrances
          </TLink>
        </EmptyState>
        <ul className="mx-auto mt-8 flex max-w-xl flex-wrap justify-center gap-2.5" aria-label="Popular places">
          {WAYS.map((w) => (
            <li key={w.href}>
              <TLink href={w.href} className="chip">
                {w.label}
              </TLink>
            </li>
          ))}
        </ul>
      </div>
    </Shell>
    </CatalogProvider>
  );
}
