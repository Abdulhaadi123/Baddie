import type { Metadata } from "next";
import { Badge, Notice, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { loadSettings } from "@/server/services/catalog";
import {
  AnnouncementCard, BrandCard, ContactCard, DeliveryCard, HomeCard, OperationsCard, OrderingCard, PaymentCard, SocialCard,
} from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  ["contact", "Contact"],
  ["brand", "Brand"],
  ["announcement", "Announcement"],
  ["delivery", "Delivery"],
  ["payment", "Payment"],
  ["ordering", "Taking orders"],
  ["operations", "Returns and stock"],
  ["home", "Home page"],
  ["social", "Social"],
] as const;

export default async function SettingsPage() {
  const { ctx } = await requireStaffPage("settings:write");
  const [s, products] = await Promise.all([loadSettings(ctx.db), ctx.db.find("products")]);
  const pickable = products
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({ id: p.id, name: p.name, ...(p.status === "active" ? {} : { note: p.status === "draft" ? "Draft" : "Archived" }) }));

  return (
    <>
      <PageHead
        title="Settings"
        sub="Everything a customer sees that is not a product: contact details, delivery, payment, the announcement bar and the home page. Each card saves on its own and the shop uses it straight away."
        actions={s.ordersOpen ? <Badge tone="ok">Taking orders</Badge> : <Badge tone="warn">Orders paused</Badge>}
      />
      {!s.ordersOpen && <Notice tone="warn">New orders are paused. Customers can browse, but checkout shows them your message. Turn orders back on under “Taking orders”.</Notice>}
      <nav className="adm-jump" aria-label="Jump to a section">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
      </nav>
      <ContactCard s={s} />
      <BrandCard s={s} />
      <AnnouncementCard s={s} />
      <DeliveryCard s={s} />
      <PaymentCard s={s} />
      <OrderingCard s={s} />
      <OperationsCard s={s} />
      <HomeCard s={s} products={pickable} />
      <SocialCard s={s} />
    </>
  );
}
