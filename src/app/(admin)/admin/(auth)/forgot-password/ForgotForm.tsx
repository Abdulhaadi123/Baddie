"use client";

import { AdminForm, Input, Submit, useFormResult } from "@/components/admin/forms";
import { forgotPasswordAction } from "./actions";

function Body() {
  const { state } = useFormResult();
  if (state.ok) {
    return (
      <div className="adm-notice" data-tone="ok" role="status">
        {state.message}
      </div>
    );
  }
  return (
    <>
      <Input label="Email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
      <Submit variant="primary" message={false}>
        Email me a reset link
      </Submit>
    </>
  );
}

export function ForgotForm() {
  return (
    <AdminForm action={forgotPasswordAction}>
      <Body />
    </AdminForm>
  );
}
