import "server-only";
import { randomBytes } from "node:crypto";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import type { MediaRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { detectImage } from "../../storage/image";
import { writeAudit, type Actor } from "../audit";
import type { Result } from "../staff";

/** Uploaded pictures. A file is accepted only when its own bytes say it is a PNG, JPEG, WebP or GIF: never because of its name or claimed type. */

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MIN_SIDE = 64;
const MAX_SIDE = 8000;

const cleanName = (name: string) =>
  name
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100) || "image";

export async function saveUpload(ctx: Ctx, actor: Actor, input: { filename: string; bytes: Buffer; alt?: string }): Promise<Result<{ media: MediaRecord }>> {
  if (!input.bytes.length) return { ok: false, error: "That file is empty." };
  if (input.bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: `That picture is ${(input.bytes.length / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` };
  const info = detectImage(input.bytes);
  if (!info) return { ok: false, error: "Upload a PNG, JPEG, WebP or GIF picture." };
  if (info.width < MIN_SIDE || info.height < MIN_SIDE) return { ok: false, error: `The picture is too small. Each side needs at least ${MIN_SIDE} pixels.` };
  if (info.width > MAX_SIDE || info.height > MAX_SIDE) return { ok: false, error: `The picture is too large. Each side can be at most ${MAX_SIDE} pixels.` };

  const now = ctx.now();
  const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomBytes(9).toString("hex")}.${info.ext}`;
  try {
    await ctx.storage.put(key, input.bytes);
  } catch (error) {
    // A cloud service can be unreachable or refuse a call. The person gets a plain message; the reason goes to the server log.
    console.error("[media] could not store a picture", error);
    return { ok: false, error: "The picture could not be saved to storage right now. Please try again in a moment." };
  }
  const media: MediaRecord = {
    id: newId("med"),
    key,
    url: ctx.storage.urlFor(key),
    filename: cleanName(input.filename),
    mime: info.mime,
    size: input.bytes.length,
    width: info.width,
    height: info.height,
    alt: (input.alt ?? "").replace(/\s+/g, " ").trim().slice(0, 200),
    createdAt: now.toISOString(),
    createdBy: actor.label,
  };
  try {
    await ctx.db.insert("media", media);
  } catch (error) {
    await ctx.storage.delete(key).catch(() => undefined); // do not leave a file nobody can find
    throw error;
  }
  await writeAudit(ctx.db, actor, { action: "media.upload", entity: "media", entityId: media.id, summary: `Uploaded ${media.filename}` }, now);
  return { ok: true, media };
}

export async function listMedia(db: Reader, query: { page?: number; perPage?: number } = {}) {
  const all = await db.find("media", { sort: { by: "createdAt", dir: "desc" } });
  const perPage = Math.max(1, query.perPage ?? 24);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: all.slice(start, start + perPage), total: all.length };
}

/** Where a picture is used, so a deletion never breaks a page. */
export async function mediaUsage(db: Reader, media: Pick<MediaRecord, "url">): Promise<string[]> {
  const [products, settings] = await Promise.all([db.find("products"), db.get("settings", "store")]);
  const used = products.filter((p) => p.image?.src === media.url || p.gallery.some((g) => g.src === media.url)).map((p) => p.name);
  if (Object.values(settings?.photos ?? {}).some((p) => p.src === media.url)) used.push("Site photos");
  return used;
}

export async function deleteMedia(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const media = await ctx.db.get("media", id);
  if (!media) return { ok: false, error: "That picture no longer exists." };
  const users = await mediaUsage(ctx.db, media);
  if (users.length) return { ok: false, error: `It is used by ${users.slice(0, 3).join(", ")}${users.length > 3 ? " and more" : ""}. Choose another picture there first.` };
  // The file goes first. If storage cannot remove it, the record stays and the same button can be pressed again; if the
  // record could not be removed afterwards, pressing it again finds the file already gone, which counts as removed.
  try {
    await ctx.storage.delete(media.key);
  } catch (error) {
    console.error("[media] could not remove a picture from storage", error);
    return { ok: false, error: "The picture could not be removed from storage right now. Please try again in a moment." };
  }
  await ctx.db.delete("media", id);
  await writeAudit(ctx.db, actor, { action: "media.delete", entity: "media", entityId: id, summary: `Deleted ${media.filename}` }, ctx.now());
  return { ok: true };
}
