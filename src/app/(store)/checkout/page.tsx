import type { Metadata } from "next";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Delivery details, delivery method and payment for your BADDIE order.",
  robots: { index: false },
};

export default function CheckoutRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Bag", href: "/cart" }, { label: "Checkout" }]} eyebrow="Nearly there" title={<>Check<em>out</em></>} />
      <CheckoutPage />
    </>
  );
}
