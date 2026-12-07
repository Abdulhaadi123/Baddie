import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountPage } from "@/components/account/AccountPage";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = { title: "My account", description: "Your BADDIE orders, addresses, wishlist and details.", robots: { index: false } };

export default function AccountRoute() {
  return (
    <Suspense
      fallback={
        <>
          <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Account" }]} eyebrow="Your account" title={<>My <em>account</em></>} />
          <div className="page-container py-10" aria-busy="true">
            <div className="h-80 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          </div>
        </>
      }
    >
      <AccountPage />
    </Suspense>
  );
}
