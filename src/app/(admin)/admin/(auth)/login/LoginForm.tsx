"use client";

import Link from "next/link";
import { AdminForm, Input, PasswordInput, Submit } from "@/components/admin/forms";
import { loginAction } from "./actions";

export function LoginForm({ next }: { next: string }) {
  return (
    <AdminForm action={loginAction}>
      <input type="hidden" name="next" value={next} />
      <Input label="Email" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
      <PasswordInput label="Password" name="password" autoComplete="current-password" />
      <Submit variant="primary" message={false} className="w-full">
        Sign in
      </Submit>
      <p className="muted" style={{ textAlign: "center" }}>
        <Link href="/admin/forgot-password" className="link">
          Forgot your password?
        </Link>
      </p>
    </AdminForm>
  );
}
