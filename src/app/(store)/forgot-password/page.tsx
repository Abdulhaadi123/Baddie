import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { ForgotForm } from "@/components/account/AuthForms";
import { PageIntro } from "@/components/shop/PageIntro";

export const metadata: Metadata = { title: "Forgot password", description: "Choose a new password for your BADDIE account.", robots: { index: false } };

export default function ForgotPasswordRoute() {
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Log in", href: "/login" }, { label: "Forgot password" }]} eyebrow="Account" title={<>Forgot your <em>password</em>?</>} />
      <AuthShell image="noir-intent">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-fg/[0.05]" aria-busy="true" />}>
          <ForgotForm />
        </Suspense>
      </AuthShell>
    </>
  );
}
