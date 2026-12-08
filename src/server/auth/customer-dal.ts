import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getContext, type Ctx } from "../context";
import { clientInfo, clientInfoFrom, isSameOrigin, type ClientInfo } from "../http";
import type { Actor } from "../services/audit";
import { customerActor, toCustomerUser, type CustomerUser } from "../services/customers";
import { readSessionToken } from "./cookies";
import { resolveSession } from "./session";

/**
 * THE ONE PLACE THE SHOP DECIDES WHO A SHOPPER IS. Shoppers are optional (anyone can check out as a guest), so most pages
 * simply call `getCustomerSession()` and show something a little different; the account pages call `requireCustomerPage`
 * and every account action calls `authorizeCustomer`. Each of them looks the session up in the database, so signing out
 * everywhere, a password change or a disabled account takes effect on the next request.
 */
export interface CustomerSession {
  ctx: Ctx;
  customer: CustomerUser;
  sessionId: string;
}

export const getCustomerSession = cache(async (): Promise<CustomerSession | null> => {
  const token = await readSessionToken("customer");
  if (!token) return null;
  const ctx = await getContext();
  const session = await resolveSession(ctx, "customer", token);
  if (!session) return null;
  const record = await ctx.db.get("customers", session.subjectId);
  if (!record || record.disabled) return null;
  return { ctx, customer: toCustomerUser(record), sessionId: session.id };
});

/** For account pages: visitors who are not signed in go to the log-in page and come back here afterwards. */
export async function requireCustomerPage(returnTo: string): Promise<CustomerSession> {
  const session = await getCustomerSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return session;
}

export type CustomerCall = CustomerSession & ClientInfo & { actor: Actor };
export type CustomerAuthorized = ({ ok: true } & CustomerCall) | { ok: false; status: 401; error: string };

const ended = { ok: false, status: 401, error: "Your session has ended. Please log in again." } as const;

/** For Server Actions. Never trusts the form: the session is looked up again. */
export async function authorizeCustomer(): Promise<CustomerAuthorized> {
  const [session, info] = await Promise.all([getCustomerSession(), clientInfo()]);
  if (!session) return ended;
  return { ok: true, ...session, ...info, actor: customerActor(session.customer, info.ip) };
}

/** For route handlers. Also refuses requests that change data when they come from another site. */
export async function authorizeCustomerRequest(request: Request): Promise<CustomerAuthorized> {
  const safe = request.method === "GET" || request.method === "HEAD";
  if (!safe && !isSameOrigin(request)) return { ok: false, status: 401, error: "Cross-site requests are not allowed." };
  const session = await getCustomerSession();
  if (!session) return ended;
  const info = clientInfoFrom(request.headers);
  return { ok: true, ...session, ...info, actor: customerActor(session.customer, info.ip) };
}
