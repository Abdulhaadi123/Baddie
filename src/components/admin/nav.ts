import type { Permission } from "@/server/auth/rbac";

/**
 * The sidebar. Each entry names the permission that makes it appear; the page itself checks the same permission on the
 * server, so hiding a link is only a courtesy. `count` names a live number shown as a badge (new orders, unread messages).
 */
export interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission: Permission;
  exact?: boolean;
  count?: "orders" | "messages";
}

export const NAV: { label: string; items: NavItem[] }[] = [
  { label: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", permission: "dashboard:view", exact: true }] },
  {
    label: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: "orders", permission: "orders:view", count: "orders" },
      { href: "/admin/customers", label: "Customers", icon: "customers", permission: "customers:view" },
      { href: "/admin/coupons", label: "Coupons", icon: "coupons", permission: "coupons:manage" },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: "products", permission: "products:view" },
      { href: "/admin/collections", label: "Collections", icon: "collections", permission: "products:view" },
      { href: "/admin/categories", label: "Categories", icon: "categories", permission: "products:view" },
      { href: "/admin/inventory", label: "Inventory", icon: "inventory", permission: "products:view" },
      { href: "/admin/media", label: "Pictures", icon: "media", permission: "products:write" },
    ],
  },
  {
    label: "Engage",
    items: [
      { href: "/admin/messages", label: "Messages", icon: "messages", permission: "messages:manage", count: "messages" },
      { href: "/admin/newsletter", label: "Newsletter", icon: "newsletter", permission: "newsletter:manage" },
    ],
  },
  {
    label: "Content",
    items: [
      { href: "/admin/content/testimonials", label: "Testimonials", icon: "testimonials", permission: "content:write" },
      { href: "/admin/content/faq", label: "FAQ", icon: "faq", permission: "content:write" },
      { href: "/admin/content/pages", label: "Policy pages", icon: "pages", permission: "content:write" },
    ],
  },
  {
    label: "Store",
    items: [
      { href: "/admin/settings", label: "Settings", icon: "settings", permission: "settings:write" },
      { href: "/admin/staff", label: "Team", icon: "staff", permission: "staff:manage" },
      { href: "/admin/audit", label: "Audit log", icon: "audit", permission: "audit:view" },
      { href: "/admin/outbox", label: "Email outbox", icon: "outbox", permission: "outbox:view" },
    ],
  },
];
