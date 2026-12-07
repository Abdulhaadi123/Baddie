import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { LoginForm } from "@/components/account/AuthForms";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = { title: "Log in", description: "Log in to your BADDIE account.", robots: { index: false } };

export default function LoginRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Log in" }]} eyebrow="Account" title={<>Log <em>in</em></>} />
      <AuthShell>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-fg/[0.05]" aria-busy="true" />}>
          <LoginForm />
        </Suspense>
      </AuthShell>
    </>
  );
}
