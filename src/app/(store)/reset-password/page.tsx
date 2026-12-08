import type { Metadata } from "next";
import { AuthHeading } from "@/components/account/AuthHeading";
import { ResetForm } from "@/components/account/AuthForms";
import { AuthShell } from "@/components/account/AuthShell";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { first, type SearchParams } from "@/lib/search-params";
import { getContext } from "@/server/context";
import { isCustomerResetTokenValid } from "@/server/services/customers";

// the link carries a secret: keep it out of search engines and out of the Referer header sent to anyone else
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordRoute({ searchParams }: { searchParams: SearchParams }) {
  const token = first((await searchParams).token);
  // only looks at the link; using it up happens when the form is sent
  const ctx = await getContext();
  const valid = token ? await isCustomerResetTokenValid(ctx, token) : false;
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Log in", href: "/login" }, { label: "New password" }]} eyebrow="Account" title={<>New <em>password</em></>} />
      <AuthShell image="noir-intent">
        {valid ? (
          <ResetForm token={token} />
        ) : (
          <div>
            <AuthHeading title={<>This link <em>has expired</em></>} text={ctx.mailer.delivers ? "Password links work once and for one hour. Ask for a fresh one and we will email it straight away." : "Password links work once and for one hour. Email sending is not set up on this shop yet, so please send us a message from the Contact page and we will help."} />
            <TLink href="/forgot-password" className="btn btn-solid btn-lg">
              Send me a new link
            </TLink>
          </div>
        )}
      </AuthShell>
    </>
  );
}
