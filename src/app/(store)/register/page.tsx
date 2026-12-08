import type { Metadata } from "next";
import { AuthHeading } from "@/components/account/AuthHeading";
import { RegisterForm } from "@/components/account/AuthForms";
import { AuthShell } from "@/components/account/AuthShell";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { first, type SearchParams } from "@/lib/search-params";
import { safeNext } from "@/lib/validation";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { getContext } from "@/server/context";
import { getOrderByToken } from "@/server/services/orders";

export const metadata: Metadata = { title: "Create an account", description: "Create a BADDIE account to track orders and save addresses.", robots: { index: false } };

export default async function RegisterRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(first(params.next));
  const session = await getCustomerSession();
  // coming from an order confirmation: the signed link proves the order is theirs, so its contact details save them typing
  const link = first(params.order) && first(params.t) ? await getOrderByToken(await getContext(), first(params.order), first(params.t)) : null;
  const prefill = link ? { name: link.customer.name, email: link.customer.email, phone: link.customer.phone } : undefined;
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Create an account" }]} eyebrow="Account" title={<>Join <em>BADDIE</em></>} />
      <AuthShell image="velvet-riot">
        {session ? (
          <div>
            <AuthHeading title={<>You already have an <em>account</em></>} text={`You are logged in as ${session.customer.email}.`} />
            <TLink href={next} className="btn btn-solid btn-lg">
              Continue
            </TLink>
          </div>
        ) : (
          <RegisterForm next={next} prefill={prefill} />
        )}
      </AuthShell>
    </>
  );
}
