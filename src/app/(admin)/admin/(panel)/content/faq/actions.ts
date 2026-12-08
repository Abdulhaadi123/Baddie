"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteFaq, moveFaq, saveFaq } from "@/server/services/admin/content";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);

const schema = z.object({
  id: id.optional(),
  group: text("the heading", { min: 1, max: 60 }),
  q: text("the question", { min: 1, max: 200 }),
  a: text("the answer", { min: 1, max: 2000 }),
  linkLabel: text("the link label", { max: 40 }),
  linkHref: text("the link address", { max: 200 }),
  published: flag,
});

export const saveFaqAction = adminAction("content:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(schema, form);
  if (!p.ok) return p.state;
  const { id: existing, ...input } = p.data;
  const result = await saveFaq(call.ctx, call.actor, existing ?? null, input);
  if (!result.ok) return outcome(result, form, "");
  refresh();
  if (existing) redirect("/admin/content/faq?notice=saved");
  return done("Added under its heading below.");
});

export const faqPublishedAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id, published: flag }), readForm(formData));
  if (!p.ok) return p.state;
  const current = await call.ctx.db.get("faq", p.data.id);
  if (!current) return fail("That question no longer exists.");
  const result = await saveFaq(call.ctx, call.actor, current.id, { group: current.group, q: current.q, a: current.a, linkLabel: current.linkLabel, linkHref: current.linkHref, published: p.data.published });
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const deleteFaqAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteFaq(call.ctx, call.actor, p.data.id);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const moveFaqAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id, direction: z.enum(["up", "down"]) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await moveFaq(call.ctx, call.actor, p.data.id, p.data.direction);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});
