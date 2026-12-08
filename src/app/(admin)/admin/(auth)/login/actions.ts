"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/server/auth/cookies";
import { safeAdminPath } from "@/server/auth/paths";
import { revokeSessionByToken } from "@/server/auth/session";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { loginStaff } from "@/server/services/staff";
import { fail, readForm } from "@/server/web/form";

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const email = String(form.email ?? "").trim();
  const password = String(form.password ?? "");
  if (!email || !password) return fail("Enter your email and password.", form);
  // refuse absurd input before spending any time hashing it
  if (email.length > 254 || password.length > 200) return fail("That email and password do not match.", form);

  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  const result = await loginStaff(ctx, { email, password, ip: info.ip, userAgent: info.userAgent });
  if (!result.ok) return fail(result.error, form);

  // a fresh session id on every sign-in; whatever cookie the browser arrived with is retired
  const previous = await readSessionToken("staff");
  if (previous) await revokeSessionByToken(ctx, previous);
  await clearSessionCookie("staff");
  await setSessionCookie("staff", result.token);
  redirect(result.staff.mustChangePassword ? "/admin/change-password" : safeAdminPath(String(form.next ?? "")));
}
