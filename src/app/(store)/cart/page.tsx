import type { Metadata } from "next";
import { CartPage } from "@/components/cart/CartPage";
import { PageIntro } from "@/components/shop/PageIntro";
import { BestSellersRail } from "@/components/storefront/BestSellersRail";

export const metadata: Metadata = {
  title: "Your bag",
  description: "Review the fragrances in your bag, add a gift note and go to checkout.",
  robots: { index: false },
};

export default function CartRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Bag" }]} eyebrow="Almost yours" title={<>Your <em>bag</em></>} />
      <CartPage />
      <BestSellersRail />
    </>
  );
}
