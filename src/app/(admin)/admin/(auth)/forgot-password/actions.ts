"use server";

import type { FormState } from "@/lib/form-state";
import { isEmail } from "@/lib/validation";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { requestStaffPasswordReset } from "@/server/services/staff";
import { done, fail, readForm } from "@/server/web/form";

export async function forgotPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const email = String(form.email ?? "").trim();
  if (!isEmail(email) || email.length > 254) return fail("Enter a valid email address.", form, { email: "Enter a valid email address." });
  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  await requestStaffPasswordReset(ctx, { email, ip: info.ip });
  // the same answer whether or not an account exists, so this form cannot be used to find out who works here
  if (!ctx.mailer.delivers) return done("Email sending is not connected, so no link was delivered. An owner can open the reset link from Team or Email outbox in the admin panel.");
  return done("If that email belongs to an account, a reset link is on its way. It works once and expires in an hour.");
}
