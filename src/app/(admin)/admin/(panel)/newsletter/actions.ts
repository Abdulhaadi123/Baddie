"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { addSubscriber, removeSubscriber } from "@/server/services/admin/inbox";
import { adminAction } from "@/server/web/action";
import { done, fail, outcome, parse, readForm, text } from "@/server/web/form";

export const addSubscriberAction = adminAction("newsletter:manage", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ email: text("an email address", { min: 3, max: 200 }) }), form);
  if (!p.ok) return p.state;
  const result = await addSubscriber(call.ctx, call.actor, p.data.email);
  refresh();
  return outcome(result.ok ? { ok: true } : { ok: false, error: result.error, field: result.field }, form, "Added to the list.");
});

export const removeSubscriberAction = adminAction("newsletter:manage", async (call, formData) => {
  const p = parse(z.object({ id: z.string().min(1).max(60) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await removeSubscriber(call.ctx, call.actor, p.data.id);
  refresh();
  return result.ok ? done("Removed.") : fail(result.error);
});
