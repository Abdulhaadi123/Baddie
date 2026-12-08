import type { Metadata } from "next";
import { ForgotForm } from "@/components/account/AuthForms";
import { AuthShell } from "@/components/account/AuthShell";
import { PageIntro } from "@/components/shop/PageIntro";
import { first, type SearchParams } from "@/lib/search-params";
import { getContext } from "@/server/context";

export const metadata: Metadata = { title: "Forgot password", description: "Get a link to choose a new password for your BADDIE account.", robots: { index: false } };

export default async function ForgotPasswordRoute({ searchParams }: { searchParams: SearchParams }) {
  const email = first((await searchParams).email);
  const { mailer } = await getContext();
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Log in", href: "/login" }, { label: "Forgot password" }]} eyebrow="Account" title={<>Forgot your <em>password</em>?</>} />
      <AuthShell image="noir-intent">
        <ForgotForm email={email} delivers={mailer.delivers} />
      </AuthShell>
    </>
  );
}
