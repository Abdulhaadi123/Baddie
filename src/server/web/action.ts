import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { authorizeStaff, type StaffCall } from "@/server/auth/dal";
import type { Permission } from "@/server/auth/rbac";
import type { FormState } from "@/lib/form-state";

/**
 * Wraps an admin Server Action so that none of them can forget the checks:
 *   - the session is looked up again and the role's permission verified (the form is never trusted to say who it is),
 *   - an expired session sends the person to sign in instead of failing silently,
 *   - an unexpected error becomes a calm message and a server log line, never a stack trace in the browser.
 * Usage:  export const saveThing = adminAction("products:write", async (call, form) => { ... return done("Saved."); });
 */
export function adminAction(
  permission: Permission | null,
  run: (call: StaffCall, form: FormData) => Promise<FormState>,
  opts: { allowPasswordChange?: boolean } = {}
) {
  return async (_previous: FormState, form: FormData): Promise<FormState> => {
    const auth = await authorizeStaff(permission, opts);
    if (!auth.ok) {
      if (auth.status === 401) redirect("/admin/login?reason=expired");
      return { ok: false, error: auth.error };
    }
    try {
      return await run(auth, form);
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound() are thrown on purpose
      console.error("[admin action failed]", error);
      return { ok: false, error: "Something went wrong and nothing was saved. Try again; if it keeps happening, check the server log." };
    }
  };
}
