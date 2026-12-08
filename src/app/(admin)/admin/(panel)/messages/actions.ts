"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteMessage, updateMessage } from "@/server/services/admin/inbox";
import { adminAction } from "@/server/web/action";
import { fail, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);

export const messageStatusAction = adminAction("messages:manage", async (call, formData) => {
  const p = parse(z.object({ id, status: z.enum(["new", "read", "replied", "archived"], { error: "Choose a status." }) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await updateMessage(call.ctx, call.actor, p.data.id, { status: p.data.status });
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const messageNoteAction = adminAction("messages:manage", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, note: text("a note", { max: 1000 }) }), form);
  if (!p.ok) return p.state;
  const result = await updateMessage(call.ctx, call.actor, p.data.id, { note: p.data.note });
  refresh();
  return outcome(result.ok ? { ok: true } : { ok: false, error: result.error }, form, "Note saved.");
});

export const deleteMessageAction = adminAction("messages:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteMessage(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  redirect("/admin/messages?notice=deleted");
});
