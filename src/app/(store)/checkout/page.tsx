import type { Metadata } from "next";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { PageIntro } from "@/components/shop/PageIntro";
import { getCustomerSession } from "@/server/auth/customer-dal";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Delivery details, delivery method and payment for your BADDIE order.",
  robots: { index: false },
};

export default async function CheckoutRoute() {
  const session = await getCustomerSession();
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Bag", href: "/cart" }, { label: "Checkout" }]} eyebrow="Nearly there" title={<>Check<em>out</em></>} />
      <CheckoutPage saved={session?.customer.addresses ?? []} />
    </>
  );
}
