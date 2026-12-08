/**
 * Cookie names, in a module with no server-only imports so the proxy (which runs separately from the app) can use it too.
 *
 * Staff and shoppers have separate cookies, so signing in to the shop never grants anything in the admin panel and the
 * two can never be confused. With HTTPS the `__Host-` prefix makes the browser refuse the cookie unless it is Secure,
 * has Path=/ and names no Domain, which stops a sibling subdomain from planting or overwriting it.
 */
export type CookieKind = "staff" | "customer";

const BASE: Record<CookieKind, string> = { staff: "baddie_admin", customer: "baddie_session" };

export const cookieName = (kind: CookieKind, secure: boolean): string => `${secure ? "__Host-" : ""}${BASE[kind]}`;

/** Both spellings, for code that only needs to know whether the visitor has a session cookie at all (the proxy). */
export const cookieNames = (kind: CookieKind): [string, string] => [cookieName(kind, true), cookieName(kind, false)];
