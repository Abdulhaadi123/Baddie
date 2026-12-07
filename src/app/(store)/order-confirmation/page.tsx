import { Suspense } from "react";
import type { Metadata } from "next";
import { ConfirmationPage } from "@/components/orders/ConfirmationPage";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = {
  title: "Order confirmation",
  description: "Your BADDIE order, what happens next and how to pay.",
  robots: { index: false },
};

export default function OrderConfirmationRoute() {
  return (
    <Suspense
      fallback={
        <>
          <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} eyebrow="Thank you" title={<>Order <em>placed</em></>} />
          <div className="page-container py-10" aria-busy="true">
            <div className="h-80 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          </div>
        </>
      }
    >
      <ConfirmationPage />
    </Suspense>
  );
}
