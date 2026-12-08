import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { roleLabel } from "@/server/auth/rbac";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage() {
  const { staff } = await requireStaffPage();
  return (
    <>
      <PageHead title="You do not have access to that" sub={`Your role is ${roleLabel(staff.role)}. If you need it, ask an owner to change your role.`} />
      <Card>
        <Link href="/admin" className="adm-btn" data-variant="primary">
          Back to the dashboard
        </Link>
      </Card>
    </>
  );
}
