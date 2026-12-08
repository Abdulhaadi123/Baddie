"use client";

import { AdminForm, PasswordInput, Submit } from "@/components/admin/forms";
import { resetPasswordAction } from "./actions";

export function ResetForm({ token }: { token: string }) {
  return (
    <AdminForm action={resetPasswordAction}>
      <input type="hidden" name="token" value={token} />
      <PasswordInput label="New password" name="password" autoComplete="new-password" minLength={12} hint="At least 12 characters. A few random words make a strong, easy password." />
      <PasswordInput label="Repeat the new password" name="confirm" autoComplete="new-password" minLength={12} />
      <Submit variant="primary" message={false}>
        Set password
      </Submit>
    </AdminForm>
  );
}
