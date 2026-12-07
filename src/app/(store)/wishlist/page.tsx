import type { Metadata } from "next";
import { PageIntro } from "@/components/shop/PageIntro";
import { WishlistPage } from "@/components/shop/WishlistPage";
import { BestSellersRail } from "@/components/storefront/BestSellersRail";

export const metadata: Metadata = {
  title: "Your wishlist",
  description: "The BADDIE fragrances you have saved for later.",
  robots: { index: false },
};

export default function WishlistRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Wishlist" }]} eyebrow="Saved for later" title={<>Your <em>wishlist</em></>} />
      <WishlistPage />
      <BestSellersRail title="Worth a look" eyebrow="Best sellers" />
    </>
  );
}
