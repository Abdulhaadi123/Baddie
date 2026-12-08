import type { Metadata } from "next";
import { AccountPage } from "@/components/account/AccountPage";
import { isTab } from "@/lib/account-tabs";
import { first, type SearchParams } from "@/lib/search-params";
import { requireCustomerPage } from "@/server/auth/customer-dal";
import { listCustomerOrders } from "@/server/services/orders";

export const metadata: Metadata = { title: "My account", description: "Your BADDIE orders, addresses, wishlist and details.", robots: { index: false } };

export default async function AccountRoute({ searchParams }: { searchParams: SearchParams }) {
  const requested = first((await searchParams).tab);
  const tab = isTab(requested) ? requested : "overview";
  const { ctx, customer } = await requireCustomerPage(tab === "overview" ? "/account" : `/account?tab=${tab}`);
  const orders = await listCustomerOrders(ctx.db, customer);
  return (
    <AccountPage
      tab={tab}
      orders={orders}
      emailsDelivered={ctx.mailer.delivers}
      customer={{ name: customer.name, email: customer.email, phone: customer.phone, newsletter: customer.newsletter, emailVerified: customer.emailVerified, addresses: customer.addresses, createdAt: customer.createdAt }}
    />
  );
}
