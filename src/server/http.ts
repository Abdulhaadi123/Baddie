import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { getConfig } from "./config";

/**
 * What the server may know about the person making a request. The address is only known when `TRUST_PROXY` says a proxy
 * we control reports it (anything a visitor can send themselves, such as a stray X-Forwarded-For, is ignored), because a
 * made-up address could otherwise be used to dodge or to trigger the per-address limits.
 */
export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

type HeaderReader = { get(name: string): string | null };

/** The client address as reported by the Nth proxy from the end of X-Forwarded-For, or null when it cannot be trusted. */
export function addressFrom(h: HeaderReader, hops: number = getConfig().proxyHops): string | null {
  if (hops < 1) return null;
  const parts = (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  // fewer entries than trusted proxies means the request did not come through them: believe nothing
  const candidate = parts.length >= hops ? parts[parts.length - hops] : null;
  return candidate && isIP(candidate) ? candidate : null;
}

const agent = (h: HeaderReader) => h.get("user-agent")?.slice(0, 200) ?? null;

export const clientInfoFrom = (h: HeaderReader): ClientInfo => ({ ip: addressFrom(h), userAgent: agent(h) });

/** For Server Actions and Server Components. */
export async function clientInfo(): Promise<ClientInfo> {
  return clientInfoFrom(await headers());
}

/**
 * Cross-site request check for route handlers that change data (Server Actions already have this built in). Browsers
 * say where a request came from in `Sec-Fetch-Site` and `Origin`; a request from another site is refused. Requests with
 * neither header do not come from a browser page, and cannot carry a visitor's cookies for an attacker anyway.
 */
export function isSameOrigin(request: Request): boolean {
  const h = request.headers;
  const site = h.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = h.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;
  try {
    const trusted = getConfig().proxyHops > 0 ? h.get("x-forwarded-host") : null;
    const host = trusted ?? h.get("host");
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
