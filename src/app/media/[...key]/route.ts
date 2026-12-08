import { getContext } from "@/server/context";
import { isSafeKey } from "@/server/storage";

/**
 * GET /media/2026/12/abc123.png: serves a picture uploaded in the admin panel. The key is checked against a strict
 * pattern before anything touches storage, only the four image types are ever served, and the response tells browsers
 * not to guess at the type or run anything. Keys are random and never reused, so the file can be cached for good.
 */
export const runtime = "nodejs";

const SERVED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const path = key.join("/");
  if (!isSafeKey(path)) return new Response("Not found", { status: 404 });
  const file = await (await getContext()).storage.get(path);
  if (!file || !SERVED.has(file.contentType)) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
