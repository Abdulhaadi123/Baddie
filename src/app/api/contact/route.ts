import { NextResponse } from "next/server";
import { getContext } from "@/server/context";
import { clientInfoFrom, isSameOrigin } from "@/server/http";
import { submitContact } from "@/server/services/engagement";

export const dynamic = "force-dynamic";

/** Contact form endpoint: validates, rate limits and stores the message for the admin panel (Messages). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false, error: "That request was not allowed." }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "That request could not be read." }, { status: 400 });
  }
  const ctx = await getContext();
  const result = await submitContact(ctx, body, clientInfoFrom(request.headers).ip);
  if (result.ok) return NextResponse.json({ ok: true });
  const status = result.errors ? 422 : result.retryAfterSec ? 429 : 400;
  return NextResponse.json({ ok: false, error: result.error, errors: result.errors }, { status, headers: result.retryAfterSec ? { "Retry-After": String(result.retryAfterSec) } : undefined });
}
