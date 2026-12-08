import type { ReactNode } from "react";
import { AdminChrome, SignOutButton, type ChromeGroup } from "@/components/admin/AdminChrome";
import { NAV } from "@/components/admin/nav";
import { getStaffSession } from "@/server/auth/dal";
import { can, roleLabel } from "@/server/auth/rbac";
import { redirect } from "next/navigation";
import { logoutAction } from "../actions";

/**
 * The sidebar and frame. A layout is not re-run on every navigation, so it is NOT where access is decided: every page
 * below calls `requireStaffPage(permission)` itself. The layout only needs to know who is looking, to draw the menu.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const session = await getStaffSession();
  if (!session) redirect("/admin/login?reason=expired");
  if (session.staff.mustChangePassword) redirect("/admin/change-password");
  const { ctx, staff } = session;

  const [orders, messages] = await Promise.all([
    can(staff.role, "orders:view") ? ctx.db.count("orders", { status: "pending" }) : 0,
    can(staff.role, "messages:manage") ? ctx.db.count("messages", { status: "new" }) : 0,
  ]);
  const counts = { orders, messages };

  const groups: ChromeGroup[] = NAV.map((g) => ({
    label: g.label,
    items: g.items
      .filter((i) => can(staff.role, i.permission))
      .map((i) => ({ href: i.href, label: i.label, icon: i.icon, exact: i.exact, count: i.count ? counts[i.count] : undefined })),
  })).filter((g) => g.items.length);

  return (
    <AdminChrome groups={groups} user={{ name: staff.name, roleLabel: roleLabel(staff.role) }} signOut={<SignOutButton action={logoutAction} />}>
      {children}
    </AdminChrome>
  );
}
