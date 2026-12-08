import "server-only";
import { isEmail } from "@/lib/validation";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import type { MessageRecord, MessageStatus, SubscriberRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { writeAudit, type Actor } from "../audit";
import type { Result } from "../staff";

/** Contact messages and newsletter subscribers, from the shop's side. */

export const MESSAGE_STATUSES: { id: MessageStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "read", label: "Read" },
  { id: "replied", label: "Replied" },
  { id: "archived", label: "Archived" },
];

export async function listMessages(db: Reader, query: { status?: MessageStatus | "all"; q?: string; page?: number; perPage?: number } = {}) {
  const all = await db.find("messages", { sort: { by: "at", dir: "desc" } });
  const counts: Record<string, number> = { all: all.length };
  for (const m of all) counts[m.status] = (counts[m.status] ?? 0) + 1;
  const q = (query.q ?? "").trim().toLowerCase();
  const filtered = all.filter((m) => (!query.status || query.status === "all" || m.status === query.status) && (!q || `${m.name} ${m.email} ${m.message} ${m.orderRef}`.toLowerCase().includes(q)));
  const perPage = Math.max(1, query.perPage ?? 25);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: filtered.slice(start, start + perPage), total: filtered.length, counts };
}

export async function updateMessage(ctx: Ctx, actor: Actor, id: string, patch: { status?: MessageStatus; note?: string }): Promise<Result<{ message: MessageRecord }>> {
  if (patch.status && !MESSAGE_STATUSES.some((s) => s.id === patch.status)) return { ok: false, error: "That is not a valid status." };
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ message: MessageRecord }>> => {
    const current = await tx.get("messages", id);
    if (!current) return { ok: false, error: "That message no longer exists." };
    const message = await tx.update("messages", id, { ...(patch.status ? { status: patch.status } : {}), ...(patch.note !== undefined ? { note: patch.note.replace(/\r\n?/g, "\n").trim().slice(0, 1000) } : {}) });
    if (patch.status && patch.status !== current.status) await writeAudit(tx, actor, { action: "message.status", entity: "message", entityId: id, summary: `Message from ${current.name}: ${current.status} → ${patch.status}` }, now);
    return { ok: true, message };
  });
}

export async function deleteMessage(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const current = await tx.get("messages", id);
    if (!current) return { ok: false, error: "That message no longer exists." };
    await tx.delete("messages", id);
    await writeAudit(tx, actor, { action: "message.delete", entity: "message", entityId: id, summary: `Deleted the message from ${current.name}` }, now);
    return { ok: true };
  });
}

/* ------------------------------------------------------------------------------------------------ newsletter */

export async function listSubscribers(db: Reader, query: { q?: string; active?: boolean; page?: number; perPage?: number } = {}) {
  const all = await db.find("subscribers", { sort: { by: "subscribedAt", dir: "desc" } });
  const q = (query.q ?? "").trim().toLowerCase();
  const filtered = all.filter((s) => (query.active === undefined || !!s.unsubscribedAt !== query.active) && (!q || s.email.includes(q)));
  const perPage = Math.max(1, query.perPage ?? 50);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: filtered.slice(start, start + perPage), total: filtered.length, active: all.filter((s) => !s.unsubscribedAt).length, all: all.length };
}

export async function addSubscriber(ctx: Ctx, actor: Actor, emailInput: string): Promise<Result<{ subscriber: SubscriberRecord }>> {
  const email = emailInput.trim().toLowerCase();
  if (!isEmail(email) || email.length > 200) return { ok: false, error: "Enter a valid email address.", field: "email" };
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ subscriber: SubscriberRecord }>> => {
    const existing = await tx.findOne("subscribers", { email });
    if (existing && !existing.unsubscribedAt) return { ok: false, error: "That address is already on the list.", field: "email" };
    const subscriber = existing
      ? await tx.update("subscribers", existing.id, { unsubscribedAt: null, subscribedAt: now.toISOString() })
      : await tx.insert("subscribers", { id: newId("sub"), email, subscribedAt: now.toISOString(), source: "admin", unsubscribedAt: null });
    await writeAudit(tx, actor, { action: "subscriber.add", entity: "subscriber", entityId: subscriber.id, summary: `Added ${email} to the newsletter` }, now);
    return { ok: true, subscriber };
  });
}

/** Removes an address from the list for good (someone asked, or it bounced). They can sign up again themselves. */
export async function removeSubscriber(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const current = await tx.get("subscribers", id);
    if (!current) return { ok: false, error: "That address is no longer on the list." };
    await tx.delete("subscribers", id);
    await writeAudit(tx, actor, { action: "subscriber.remove", entity: "subscriber", entityId: id, summary: `Removed ${current.email} from the newsletter` }, now);
    return { ok: true };
  });
}

/** Spreadsheet programs run a cell that starts with = + - or @ as a formula, so such cells are made harmless. */
const csvCell = (v: string): string => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The people currently on the list, as a CSV file for a mailing tool. */
export async function subscribersCsv(db: Reader): Promise<string> {
  const rows = (await db.find("subscribers", { sort: { by: "subscribedAt", dir: "desc" } })).filter((s) => !s.unsubscribedAt);
  return ["email,subscribed_at,source", ...rows.map((s) => [s.email, s.subscribedAt, s.source].map(csvCell).join(","))].join("\r\n") + "\r\n";
}
