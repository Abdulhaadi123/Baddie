import type { Metadata } from "next";
import { PackageSearch } from "lucide-react";
import { ConfirmationPage } from "@/components/orders/ConfirmationPage";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { first, type SearchParams } from "@/lib/search-params";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { getContext } from "@/server/context";
import { loadSettings } from "@/server/services/catalog";
import { getCustomerOrder, getOrderByToken, toPublicOrder } from "@/server/services/orders";
import type { OrderRecord } from "@/server/db/schema";

export const metadata: Metadata = {
  title: "Order confirmation",
  description: "Your BADDIE order, what happens next and how to pay.",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function OrderConfirmationRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const number = first(params.order);
  const token = first(params.t);
  const [session, ctx] = [await getCustomerSession(), await getContext()];

  // the signed link from checkout (also emailed), or being signed in as the owner of the order
  let record: OrderRecord | null = null;
  if (number && token) record = await getOrderByToken(ctx, number, token);
  if (!record && number && session) record = await getCustomerOrder(ctx.db, number, session.customer);

  if (!record) {
    return (
      <>
        <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Order confirmation" }]} eyebrow="Order" title={<>We could not find <em>that order</em></>} />
        <div className="page-container py-12 sm:py-16">
          <EmptyState icon={<PackageSearch strokeWidth={1.4} />} title="This link does not match an order" text="Open the link from your confirmation email, or track the order with its number and the email or phone you used at checkout.">
            <TLink href="/track-order" className="btn btn-solid btn-lg">
              Track an order
            </TLink>
            <TLink href="/shop" className="btn btn-ghost btn-lg">
              Keep shopping
            </TLink>
          </EmptyState>
        </div>
      </>
    );
  }

  const order = toPublicOrder(record);
  // the account number is only revealed to someone who is about to pay by transfer
  const bank = order.paymentMethod === "bank-transfer" && order.paymentStatus === "awaiting-transfer" && order.status !== "cancelled" ? (await loadSettings(ctx.db)).bank : null;
  const mine = !!session && record.customerId === session.customer.id;
  const registerHref = `/register?order=${encodeURIComponent(order.number)}${token ? `&t=${encodeURIComponent(token)}` : ""}&next=${encodeURIComponent("/account")}`;
  return <ConfirmationPage order={order} token={token || null} bank={bank} mine={mine} registerHref={registerHref} />;
}
