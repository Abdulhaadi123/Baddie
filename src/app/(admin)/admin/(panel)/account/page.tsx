import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, PageHead } from "@/components/admin/ui";
import { formatDateTimeLong } from "@/lib/format";
import { describeAgent } from "@/lib/user-agent";
import { requireStaffPage } from "@/server/auth/dal";
import { roleLabel } from "@/server/auth/rbac";
import { listSessions } from "@/server/auth/session";
import { PasswordForm } from "../../(auth)/change-password/PasswordForm";
import { NameForm } from "./AccountForms";
import { endSessionAction, signOutOthersAction } from "./actions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const { ctx, staff, sessionId } = await requireStaffPage();
  const sessions = (await listSessions(ctx, "staff", staff.id)).sort((a, b) => (a.id === sessionId ? -1 : b.id === sessionId ? 1 : b.lastSeenAt.localeCompare(a.lastSeenAt)));

  return (
    <>
      <PageHead title="My account" sub="Your name, your password and the devices you are signed in on." />
      <div className="adm-grid" data-cols="2">
        <Card title="Profile">
          <NameForm name={staff.name} email={staff.email} role={roleLabel(staff.role)} />
        </Card>
        <Card title="Change password">
          <p className="muted" style={{ marginBottom: "1rem" }}>Changing it signs you out everywhere else.</p>
          <PasswordForm />
        </Card>
      </div>
      <Card
        title={`Signed in on ${sessions.length} ${sessions.length === 1 ? "device" : "devices"}`}
        actions={sessions.length > 1 ? <ActionButton action={signOutOthersAction} confirm="Sign out of every other device?">Sign out everywhere else</ActionButton> : undefined}
        flush
      >
        <ul className="adm-lines">
          {sessions.map((s) => (
            <li key={s.id} style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <b>{describeAgent(s.userAgent)}</b> {s.id === sessionId && <Badge tone="ok">This device</Badge>}
                <div className="muted" style={{ fontSize: "0.8rem" }}>
                  {s.ip ?? "Unknown address"} · signed in {formatDateTimeLong(s.createdAt)} · last active {formatDateTimeLong(s.lastSeenAt)}
                </div>
              </div>
              {s.id !== sessionId && (
                <ActionButton action={endSessionAction} fields={{ id: s.id }}>
                  Sign out
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
