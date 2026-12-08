"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie, readSessionToken } from "@/server/auth/cookies";
import { getStaffSession } from "@/server/auth/dal";
import { revokeSessionByToken } from "@/server/auth/session";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { logoutAudit } from "@/server/services/staff";

/** Ends this browser's session on the server (not just the cookie) and returns to the sign-in page. */
export async function logoutAction(): Promise<void> {
  const [token, session, info] = await Promise.all([readSessionToken("staff"), getStaffSession(), clientInfo()]);
  const ctx = await getContext();
  if (token) await revokeSessionByToken(ctx, token);
  if (session) await logoutAudit(ctx, session.staff, info.ip);
  await clearSessionCookie("staff");
  redirect("/admin/login?reason=signed-out");
}
