import { NextResponse, type NextRequest } from "next/server";
import { cookieNames } from "@/server/auth/cookie-names";
import { isPublicAdminPath, safeAdminPath } from "@/server/auth/paths";

/**
 * A fast, optimistic gate in front of the admin panel: visitors with no session cookie never reach an admin page, they
 * are sent to the sign-in page and brought back afterwards. This is a convenience, NOT the security check. A cookie that
 * is present may still be expired, forged or revoked, so every admin page, Server Action and route handler verifies the
 * session against the database itself (see src/server/auth/dal.ts).
 *
 * Server Actions are let through here on purpose: they are POSTs to the page's own address, and one that arrives with an
 * expired session must get an answer the page can show, not a redirect the browser would try to replay as a form post.
 */
export function proxy(request: NextRequest) {
  const { nextUrl } = request;
  const pathname = nextUrl.pathname;

  // tell the page where the visitor was headed, so sign-in can bring them back. Overwrites anything the client sent.
  const here = new URL(nextUrl);
  here.searchParams.delete("_rsc");
  const forwarded = new Headers(request.headers);
  forwarded.set("x-admin-path", safeAdminPath(`${here.pathname}${here.search}`));

  const signedInLooking = cookieNames("staff").some((name) => request.cookies.has(name));
  const isServerAction = request.headers.has("next-action");

  if (!isPublicAdminPath(pathname) && !signedInLooking && !isServerAction) {
    const login = nextUrl.clone();
    login.pathname = "/admin/login";
    login.search = "";
    const back = safeAdminPath(`${here.pathname}${here.search}`);
    if (back !== "/admin") login.searchParams.set("next", back);
    // 303 turns a form POST into a GET of the sign-in page
    return NextResponse.redirect(login, request.method === "GET" || request.method === "HEAD" ? 307 : 303);
  }
  return NextResponse.next({ request: { headers: forwarded } });
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
