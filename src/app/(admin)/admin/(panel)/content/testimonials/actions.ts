"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteTestimonial, moveTestimonial, saveTestimonial } from "@/server/services/admin/content";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);

const schema = z.object({
  id: id.optional(),
  quote: text("what the customer said", { min: 1, max: 400 }),
  name: text("the customer’s name", { min: 1, max: 60 }),
  city: text("the city", { max: 60 }),
  scent: text("the fragrance", { max: 60 }),
  isSample: flag,
  published: flag,
});

export const saveTestimonialAction = adminAction("content:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(schema, form);
  if (!p.ok) return p.state;
  const { id: existing, ...input } = p.data;
  const result = await saveTestimonial(call.ctx, call.actor, existing ?? null, input);
  if (!result.ok) return outcome(result, form, "");
  refresh();
  if (existing) redirect("/admin/content/testimonials?notice=saved");
  return done("Added to the list below.");
});

export const testimonialPublishedAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id, published: flag }), readForm(formData));
  if (!p.ok) return p.state;
  const current = await call.ctx.db.get("testimonials", p.data.id);
  if (!current) return fail("That line no longer exists.");
  const result = await saveTestimonial(call.ctx, call.actor, current.id, { quote: current.quote, name: current.name, city: current.city, scent: current.scent, isSample: current.isSample, published: p.data.published });
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const deleteTestimonialAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteTestimonial(call.ctx, call.actor, p.data.id);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const moveTestimonialAction = adminAction("content:write", async (call, formData) => {
  const p = parse(z.object({ id, direction: z.enum(["up", "down"]) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await moveTestimonial(call.ctx, call.actor, p.data.id, p.data.direction);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});
