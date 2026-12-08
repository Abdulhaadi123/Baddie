import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getContext, type Ctx } from "../context";
import { clientInfo, clientInfoFrom, isSameOrigin, type ClientInfo } from "../http";
import { staffActor, toStaffUser, type StaffUser } from "../services/staff";
import type { Actor } from "../services/audit";
import { readSessionToken } from "./cookies";
import { safeAdminPath } from "./paths";
import { can, type Permission } from "./rbac";
import { resolveSession } from "./session";

/**
 * THE ONE PLACE THE ADMIN PANEL DECIDES WHO YOU ARE.
 *
 * The proxy only checks that a session cookie exists, which is a convenience that saves a round trip. It is not a
 * security boundary: layouts are not re-run on every navigation and Server Actions are plain POST requests to the page's
 * address. So every admin page calls `requireStaffPage`, and every Server Action and route handler calls
 * `authorizeStaff`, and both of those look the session up in the database on every request.
 */
export interface StaffSession {
  ctx: Ctx;
  staff: StaffUser;
  sessionId: string;
}

/** The signed-in staff member for this request, or null. Deduplicated within one request. */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const token = await readSessionToken("staff");
  if (!token) return null;
  const ctx = await getContext();
  const session = await resolveSession(ctx, "staff", token);
  if (!session) return null;
  const record = await ctx.db.get("staff", session.subjectId);
  if (!record || record.disabled) return null;
  return { ctx, staff: toStaffUser(record), sessionId: session.id };
});

/**
 * For admin pages. Sends visitors who are not signed in to the sign-in page (and back afterwards), sends accounts that
 * must pick a new password to do that first, and sends staff whose role lacks `permission` to a "no access" page.
 */
export async function requireStaffPage(permission?: Permission): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) {
    const back = safeAdminPath((await headers()).get("x-admin-path"));
    redirect(`/admin/login?reason=expired${back !== "/admin" ? `&next=${encodeURIComponent(back)}` : ""}`);
  }
  if (session.staff.mustChangePassword) redirect("/admin/change-password");
  if (permission && !can(session.staff.role, permission)) redirect("/admin/no-access");
  return session;
}

/** Like `requireStaffPage` for the one screen a "must change password" account is allowed to see. */
export async function requireStaffForPasswordChange(): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) redirect("/admin/login");
  return session;
}

export type StaffCall = StaffSession & ClientInfo & { actor: Actor };
export type Authorized = ({ ok: true } & StaffCall) | { ok: false; status: 401 | 403; error: string };

async function decide(session: StaffSession | null, info: ClientInfo, permission: Permission | null, allowPasswordChange: boolean): Promise<Authorized> {
  if (!session) return { ok: false, status: 401, error: "Your session has ended. Sign in again to continue." };
  if (session.staff.mustChangePassword && !allowPasswordChange) return { ok: false, status: 403, error: "Choose a new password before doing anything else." };
  if (permission && !can(session.staff.role, permission)) return { ok: false, status: 403, error: "Your role does not allow that." };
  return { ok: true, ...session, ...info, actor: staffActor(session.staff, info.ip) };
}

/** For Server Actions. Never trusts the form: the session is looked up again and the permission checked. */
export async function authorizeStaff(permission: Permission | null, opts: { allowPasswordChange?: boolean } = {}): Promise<Authorized> {
  return decide(await getStaffSession(), await clientInfo(), permission, !!opts.allowPasswordChange);
}

/** For route handlers. Also refuses requests that change data when they come from another site. */
export async function authorizeStaffRequest(request: Request, permission: Permission | null): Promise<Authorized> {
  const safe = request.method === "GET" || request.method === "HEAD";
  if (!safe && !isSameOrigin(request)) return { ok: false, status: 403, error: "Cross-site requests are not allowed." };
  return decide(await getStaffSession(), clientInfoFrom(request.headers), permission, false);
}
