import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Badge, Card, PageHead } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { ROLES, roleLabel } from "@/server/auth/rbac";
import { listStaff } from "@/server/services/staff";

export const metadata: Metadata = { title: "Team" };

export default async function StaffPage() {
  const { ctx, staff: me } = await requireStaffPage("staff:manage");
  const team = await listStaff(ctx);
  return (
    <>
      <PageHead
        title="Team"
        sub="Everyone who can sign in to this panel, and what they are allowed to do."
        actions={
          <Link href="/admin/staff/new" className="adm-btn" data-variant="primary">
            <UserPlus size={16} aria-hidden="true" /> Invite someone
          </Link>
        }
      />
      <Card flush>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Last signed in</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link href={`/admin/staff/${m.id}`} className="cell-main">
                      {m.name}
                    </Link>{" "}
                    {m.id === me.id && <Badge tone="info">You</Badge>}
                    <div className="muted" style={{ fontSize: "0.78rem" }}>{m.email}</div>
                  </td>
                  <td>{roleLabel(m.role)}</td>
                  <td className="muted">{m.lastLoginAt ? formatDateTime(m.lastLoginAt) : "Never"}</td>
                  <td>{m.disabled ? <Badge tone="bad">Switched off</Badge> : m.mustChangePassword ? <Badge tone="warn">Invitation pending</Badge> : <Badge tone="ok">Active</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="What each role can do">
        <dl className="adm-kv">
          {ROLES.map((r) => (
            <div key={r.id} style={{ display: "contents" }}>
              <dt><b>{r.label}</b></dt>
              <dd>{r.blurb}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}
