import type { Metadata } from "next";
import { AuthHeading } from "@/components/account/AuthHeading";
import { LoginForm } from "@/components/account/AuthForms";
import { AuthShell } from "@/components/account/AuthShell";
import { PageIntro } from "@/components/shop/PageIntro";
import { Notice } from "@/components/ui/Form";
import { TLink } from "@/components/shell/Transition";
import { first, type SearchParams } from "@/lib/search-params";
import { safeNext } from "@/lib/validation";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { logoutAction } from "../account/auth-actions";

export const metadata: Metadata = { title: "Log in", description: "Log in to your BADDIE account.", robots: { index: false } };

const REASONS: Record<string, { tone: "success" | "info"; text: string }> = {
  reset: { tone: "success", text: "Your password has been changed. Log in with the new one." },
  deleted: { tone: "info", text: "Your account has been deleted." },
};

export default async function LoginRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(first(params.next));
  const session = await getCustomerSession();
  const reason = REASONS[first(params.reason)];
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Log in" }]} eyebrow="Account" title={<>Log <em>in</em></>} />
      <AuthShell>
        {session ? (
          <div>
            <AuthHeading title={<>You are <em>logged in</em></>} text={`Logged in as ${session.customer.email}.`} />
            <div className="flex flex-wrap gap-3">
              <TLink href={next} className="btn btn-solid btn-lg">
                Continue
              </TLink>
              <form action={logoutAction}>
                <button type="submit" className="btn btn-ghost btn-lg">
                  Log out
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {reason && (
              <Notice tone={reason.tone} className="mb-6">
                {reason.text}
              </Notice>
            )}
            <LoginForm next={next} email={first(params.email)} />
          </>
        )}
      </AuthShell>
    </>
  );
}
