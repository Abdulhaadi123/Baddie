import { Suspense } from "react";
import type { Metadata } from "next";
import { TrackOrderPage } from "@/components/orders/TrackOrderPage";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = {
  title: "Track an order",
  description: "Follow your BADDIE order from the box to your door with your order number.",
  robots: { index: false },
};

export default function TrackOrderRoute() {
  return (
    <Suspense
      fallback={
        <>
          <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Track an order" }]} eyebrow="Where is it?" title={<>Track an <em>order</em></>} />
          <div className="page-container py-10" aria-busy="true">
            <div className="h-40 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          </div>
        </>
      }
    >
      <TrackOrderPage />
    </Suspense>
  );
}
