import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { RegisterForm } from "@/components/account/AuthForms";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = { title: "Create an account", description: "Create a BADDIE account to track orders and save addresses.", robots: { index: false } };

export default function RegisterRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Create an account" }]} eyebrow="Account" title={<>Join <em>BADDIE</em></>} />
      <AuthShell image="velvet-riot">
        <Suspense fallback={<div className="h-[34rem] animate-pulse rounded-3xl bg-fg/[0.05]" aria-busy="true" />}>
          <RegisterForm />
        </Suspense>
      </AuthShell>
    </>
  );
}
