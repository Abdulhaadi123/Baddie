import type { Metadata } from "next";
import { Card, PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { InviteForm } from "../StaffForms";

export const metadata: Metadata = { title: "Invite someone" };

export default async function InvitePage() {
  await requireStaffPage("staff:manage");
  return (
    <>
      <PageHead title="Invite someone" crumb={{ href: "/admin/staff", label: "Team" }} sub="They get an email with a link to choose their own password. You never see or set it." />
      <div style={{ maxWidth: "40rem" }}>
        <Card>
          <InviteForm />
        </Card>
      </div>
    </>
  );
}
