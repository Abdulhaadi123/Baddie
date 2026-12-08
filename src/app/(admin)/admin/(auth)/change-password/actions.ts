"use server";

import { redirect } from "next/navigation";
import { adminAction } from "@/server/web/action";
import { fail, readForm } from "@/server/web/form";
import { changeStaffPassword } from "@/server/services/staff";

/** Used by the forced "choose your own password" screen and by Account. */
export const changePasswordAction = adminAction(
  null,
  async (call, formData) => {
    const form = readForm(formData);
    const next = String(form.next ?? "");
    if (next !== String(form.confirm ?? "")) return fail("The two new passwords do not match.", form, { confirm: "The two new passwords do not match." });
    const result = await changeStaffPassword(call.ctx, call.staff, { current: String(form.current ?? ""), next, keepSessionId: call.sessionId, ip: call.ip });
    if (!result.ok) return fail(result.error, form, result.field ? { [result.field]: result.error } : undefined);
    if (call.staff.mustChangePassword) redirect("/admin");
    return { ok: true, message: "Password changed. Other devices have been signed out." };
  },
  { allowPasswordChange: true }
);
