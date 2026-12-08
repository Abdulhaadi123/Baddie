"use client";

import { AdminForm, PasswordInput, Submit } from "@/components/admin/forms";
import { changePasswordAction } from "./actions";

export function PasswordForm() {
  return (
    <AdminForm action={changePasswordAction}>
      <PasswordInput label="Current password" name="current" autoComplete="current-password" />
      <PasswordInput label="New password" name="next" autoComplete="new-password" minLength={12} hint="At least 12 characters." />
      <PasswordInput label="Repeat the new password" name="confirm" autoComplete="new-password" minLength={12} />
      <Submit variant="primary">Change password</Submit>
    </AdminForm>
  );
}
