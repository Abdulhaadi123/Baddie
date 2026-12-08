import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { CatalogProvider } from "@/components/catalog/CatalogProvider";
import { Shell } from "@/components/shell/Shell";
import { ShopperProvider, type Shopper } from "@/components/shopper/ShopperProvider";
import { ANNOUNCEMENT_COOKIE } from "@/lib/announcement";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { getCatalog } from "@/server/web/catalog";

/** Every live page depends on the database, so none of them is prerendered at build time. */
export const dynamic = "force-dynamic";

/** Every customer-facing page lives in this group and shares the shell (header, menu, bag, footer), the live catalogue and who is signed in. */
export default async function StoreLayout({ children }: { children: ReactNode }) {
  const [catalog, session, jar] = await Promise.all([getCatalog(), getCustomerSession(), cookies()]);
  const shopper: Shopper | null = session
    ? { id: session.customer.id, name: session.customer.name, email: session.customer.email, phone: session.customer.phone, emailVerified: session.customer.emailVerified, wishlist: session.customer.wishlist }
    : null;
  return (
    <CatalogProvider catalog={catalog}>
      <ShopperProvider shopper={shopper}>
        <Shell closedAnnouncement={jar.get(ANNOUNCEMENT_COOKIE)?.value ?? ""}>{children}</Shell>
      </ShopperProvider>
    </CatalogProvider>
  );
}
