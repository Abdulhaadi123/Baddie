"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { AdminForm, Input, Select, Submit, useFormResult } from "@/components/admin/forms";
import type { FormState } from "@/lib/form-state";
import { ROLES } from "@/server/auth/rbac";
import { inviteStaffAction, resetStaffAccessAction, saveStaffAction } from "./actions";

const ROLE_OPTIONS = ROLES.map((r) => ({ value: r.id, label: `${r.label}: ${r.blurb}` }));

/** The one-time link, shown once with a copy button. Whoever has it can set that person's password, so treat it like one. */
export function InviteLink({ url, note }: { url: string; note?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="adm-notice" data-tone="ok" role="status">
      <p style={{ margin: 0 }}><b>{note ?? "Share this link with them if the email does not arrive."}</b> It works once and expires in 3 days. Anyone who has it can choose that person’s password, so send it privately.</p>
      <div className="row" style={{ marginTop: "0.6rem", flexWrap: "nowrap" }}>
        <input readOnly value={url} aria-label="One-time link" className="adm-input" style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.78rem" }} onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          className="adm-btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* the field is selectable, so copying by hand still works */
            }
          }}
        >
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

/** Reads the form's last answer, so the link appears right under the button that created it. */
function InviteResult() {
  const { state } = useFormResult();
  if (!state.ok || !state.data?.inviteUrl) return null;
  return <InviteLink url={state.data.inviteUrl} note={state.data.emailed === "no" ? "Email sending is not connected, so send them this link yourself." : undefined} />;
}

export function InviteForm() {
  return (
    <AdminForm action={inviteStaffAction}>
      <div className="adm-form-grid">
        <Input label="Their name" name="name" required minLength={2} maxLength={80} autoComplete="off" />
        <Input label="Their email" name="email" type="email" required maxLength={200} autoComplete="off" />
      </div>
      <Select label="Role" name="role" options={ROLE_OPTIONS} defaultValue="manager" hint="You can change this later." />
      <Submit variant="primary">Send invitation</Submit>
      <InviteResult />
    </AdminForm>
  );
}

export function EditStaffForm({ id, name, role, isSelf }: { id: string; name: string; role: string; isSelf: boolean }) {
  return (
    <AdminForm action={saveStaffAction}>
      <input type="hidden" name="id" value={id} />
      <Input label="Name" name="name" defaultValue={name} required minLength={2} maxLength={80} />
      <Select label="Role" name="role" options={ROLE_OPTIONS} defaultValue={role} disabled={isSelf} hint={isSelf ? "You cannot change your own role. Ask another owner." : undefined} />
      {isSelf && <input type="hidden" name="role" value={role} />}
      <Submit variant="primary">Save</Submit>
    </AdminForm>
  );
}

export function ResetAccess({ id }: { id: string }) {
  const [state, action, pending] = useActionState(resetStaffAccessAction, {} as FormState);
  const [armed, setArmed] = useState(false);
  return (
    <div className="stack">
      <form action={action} className="row">
        <input type="hidden" name="id" value={id} />
        {armed ? (
          <>
            <span className="muted" role="alert">Sign them out everywhere and invalidate their password?</span>
            <button type="submit" className="adm-btn" data-variant="danger" disabled={pending} onClick={() => setTimeout(() => setArmed(false), 0)}>Yes, reset</button>
            <button type="button" className="adm-btn" data-variant="ghost" onClick={() => setArmed(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" className="adm-btn" onClick={() => setArmed(true)}>Reset their access</button>
        )}
      </form>
      {state.error && <p role="alert" className="adm-error">{state.error}</p>}
      {state.ok && state.data?.inviteUrl && <InviteLink url={state.data.inviteUrl} note={state.data.emailed === "yes" ? "A fresh link was emailed to them." : "Email sending is not connected, so send them this link yourself."} />}
    </div>
  );
}
