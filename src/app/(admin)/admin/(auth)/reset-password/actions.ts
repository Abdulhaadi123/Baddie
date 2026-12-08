"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { resetStaffPasswordWithToken } from "@/server/services/staff";
import { fail, readForm } from "@/server/web/form";

export async function resetPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const token = String(form.token ?? "");
  const password = String(form.password ?? "");
  if (password !== String(form.confirm ?? "")) return fail("The two passwords do not match.", form, { confirm: "The two passwords do not match." });
  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  const result = await resetStaffPasswordWithToken(ctx, { token, password, ip: info.ip });
  if (!result.ok) return fail(result.error, form, result.field ? { [result.field]: result.error } : undefined);
  redirect("/admin/login?reason=reset");
}
