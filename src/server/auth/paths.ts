/** Admin URL rules shared by the proxy and the pages. No server-only imports: the proxy runs apart from the app. */

/** Reachable without signing in. Everything else under /admin needs a session. */
export const PUBLIC_ADMIN_PATHS = ["/admin/login", "/admin/forgot-password", "/admin/reset-password"] as const;

export const isPublicAdminPath = (pathname: string): boolean => PUBLIC_ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * Where to send someone after they sign in. Only paths inside the admin panel are accepted, so a crafted link cannot
 * bounce a freshly signed-in admin to another site, and the sign-in pages themselves are excluded to avoid loops.
 */
export function safeAdminPath(value: string | null | undefined, fallback = "/admin"): string {
  if (!value || value.length > 500) return fallback;
  if (!/^\/admin(?:[/?#]|$)/.test(value)) return fallback;
  // no scheme tricks, backslashes, control characters or protocol-relative segments
  if (/[\\\u0000-\u001f\u007f]/.test(value) || value.includes("//")) return fallback;
  const path = value.split(/[?#]/)[0];
  if (isPublicAdminPath(path) || path === "/admin/logout") return fallback;
  return value;
}
