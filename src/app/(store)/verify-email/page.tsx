import type { Metadata } from "next";
import { AuthHeading } from "@/components/account/AuthHeading";
import { VerifyEmailForm } from "@/components/account/AuthForms";
import { AuthShell } from "@/components/account/AuthShell";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { first, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function VerifyEmailRoute({ searchParams }: { searchParams: SearchParams }) {
  const token = first((await searchParams).token);
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Confirm your email" }]} eyebrow="Account" title={<>Confirm your <em>email</em></>} />
      <AuthShell>
        {token ? (
          <VerifyEmailForm token={token} />
        ) : (
          <div>
            <AuthHeading title={<>Open the link from <em>your email</em></>} text="We sent a confirmation link when you created your account. If you cannot find it, log in and ask for a new one from your account page." />
            <TLink href="/account" className="btn btn-solid btn-lg">
              Go to my account
            </TLink>
          </div>
        )}
      </AuthShell>
    </>
  );
}
