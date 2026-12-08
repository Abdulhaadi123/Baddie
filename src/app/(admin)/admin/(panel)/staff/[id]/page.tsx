import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, KV, PageHead } from "@/components/admin/ui";
import { formatDateTime, formatDateTimeLong } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { roleLabel } from "@/server/auth/rbac";
import { listSessions } from "@/server/auth/session";
import { listAudit } from "@/server/services/audit";
import { getStaff } from "@/server/services/staff";
import { EditStaffForm, ResetAccess } from "../StaffForms";
import { disableStaffAction } from "../actions";

export const metadata: Metadata = { title: "Team member" };

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, staff: me } = await requireStaffPage("staff:manage");
  const { id } = await params;
  const member = await getStaff(ctx, id);
  if (!member) notFound();
  const isSelf = member.id === me.id;
  const [sessions, activity] = await Promise.all([listSessions(ctx, "staff", member.id), listAudit(ctx.db, { actorId: member.id, limit: 10 })]);

  return (
    <>
      <PageHead
        title={member.name}
        crumb={{ href: "/admin/staff", label: "Team" }}
        sub={member.email}
        actions={member.disabled ? <Badge tone="bad">Switched off</Badge> : member.mustChangePassword ? <Badge tone="warn">Invitation pending</Badge> : <Badge tone="ok">Active</Badge>}
      />
      <div className="adm-grid" data-split="main">
        <div className="stack">
          <Card title="Details">
            <EditStaffForm id={member.id} name={member.name} role={member.role} isSelf={isSelf} />
          </Card>
          <Card title="Recent activity" flush>
            {activity.rows.length === 0 ? (
              <Empty title="Nothing yet">Their changes appear here and in the audit log.</Empty>
            ) : (
              <ul className="adm-lines">
                {activity.rows.map((a) => (
                  <li key={a.id} style={{ justifyContent: "space-between" }}>
                    <span>{a.summary}</span>
                    <span className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(a.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="stack">
          <Card title="Account">
            <KV
              rows={[
                ["Role", roleLabel(member.role)],
                ["Added", formatDateTimeLong(member.createdAt)],
                ["Last signed in", member.lastLoginAt ? formatDateTimeLong(member.lastLoginAt) : "Never"],
                ["Signed in on", `${sessions.length} ${sessions.length === 1 ? "device" : "devices"}`],
              ]}
            />
          </Card>
          {!isSelf ? (
            <Card title="Access">
              <div className="stack" style={{ gap: "0.8rem" }}>
                <p className="muted" style={{ fontSize: "0.82rem" }}>For a lost or possibly stolen password. It signs them out everywhere and gives them a new link to choose a password.</p>
                <ResetAccess id={member.id} />
                {member.disabled ? (
                  <ActionButton action={disableStaffAction} fields={{ id: member.id }} size="md">
                    Switch the account on
                  </ActionButton>
                ) : (
                  <ActionButton action={disableStaffAction} fields={{ id: member.id, disabled: "on" }} variant="danger" size="md" confirm="Switch it off and sign them out?">
                    Switch the account off
                  </ActionButton>
                )}
              </div>
            </Card>
          ) : (
            <Card title="This is you">
              <p className="muted">Change your own password and see your devices under My account.</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
