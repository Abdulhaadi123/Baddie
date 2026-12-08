import "server-only";
import { cookies } from "next/headers";
import { getConfig } from "../config";
import { cookieName, type CookieKind } from "./cookie-names";

/**
 * The session cookie: HttpOnly (scripts cannot read it), SameSite=Lax (not sent on cross-site form posts), Secure over
 * HTTPS, and holding nothing but the random session token. Staff get a browser-session cookie that disappears when the
 * browser closes; shoppers keep theirs until the server-side session ends.
 */
function attributes(secure: boolean) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
}

export async function setSessionCookie(kind: CookieKind, token: string, expiresAt?: Date): Promise<void> {
  const { cookieSecure } = getConfig();
  const jar = await cookies();
  jar.set(cookieName(kind, cookieSecure), token, { ...attributes(cookieSecure), ...(kind === "customer" && expiresAt ? { expires: expiresAt } : {}) });
}

export async function clearSessionCookie(kind: CookieKind): Promise<void> {
  const { cookieSecure } = getConfig();
  const jar = await cookies();
  jar.set(cookieName(kind, cookieSecure), "", { ...attributes(cookieSecure), maxAge: 0 });
}

export async function readSessionToken(kind: CookieKind): Promise<string | undefined> {
  const { cookieSecure } = getConfig();
  return (await cookies()).get(cookieName(kind, cookieSecure))?.value;
}
