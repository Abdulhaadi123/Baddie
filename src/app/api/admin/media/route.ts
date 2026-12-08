import { NextResponse } from "next/server";
import { authorizeStaffRequest } from "@/server/auth/dal";
import { MAX_UPLOAD_BYTES, saveUpload } from "@/server/services/admin/media";

/**
 * POST /api/admin/media: one picture per request, sent as multipart form data (`file`, and an optional `alt`).
 * Only signed-in staff who may edit products can upload; requests from other sites are refused; the body is read with a
 * hard size cap so nobody can fill the server's memory; and the file is accepted only when its own bytes are a real image.
 */
export const runtime = "nodejs";

const ENVELOPE = 64 * 1024; // the multipart framing around the file

const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Reads the request body but gives up as soon as it is bigger than `max`. */
async function readCapped(request: Request, max: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

export async function POST(request: Request) {
  const auth = await authorizeStaffRequest(request, "products:write");
  if (!auth.ok) return reply(auth.status, { error: auth.error });

  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data")) return reply(415, { error: "Send the picture as a form upload." });
  const declared = Number(request.headers.get("content-length") ?? 0);
  const limit = MAX_UPLOAD_BYTES + ENVELOPE;
  const tooBig = reply(413, { error: `That picture is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` });
  if (declared > limit) return tooBig;

  const body = await readCapped(request, limit);
  if (!body) return tooBig;

  let form: FormData;
  try {
    form = await new Response(body as BodyInit, { headers: { "content-type": type } }).formData();
  } catch {
    return reply(400, { error: "That upload could not be read. Try again." });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return reply(400, { error: "Choose a picture to upload." });
  if (file.size > MAX_UPLOAD_BYTES) return tooBig;

  const alt = form.get("alt");
  const result = await saveUpload(auth.ctx, auth.actor, { filename: file.name, bytes: Buffer.from(await file.arrayBuffer()), alt: typeof alt === "string" ? alt : "" });
  if (!result.ok) return reply(422, { error: result.error });
  const { media } = result;
  return reply(201, { media: { id: media.id, url: media.url, filename: media.filename, width: media.width, height: media.height, alt: media.alt, size: media.size } });
}
