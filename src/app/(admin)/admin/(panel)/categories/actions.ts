"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteCategory, moveInOrder, saveCategory } from "@/server/services/admin/catalog";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);
const colour = z.string({ error: "Choose a colour." }).trim().regex(/^#[0-9a-fA-F]{6}$/, "Choose a colour.");

export const saveCategoryAction = adminAction("catalogue:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(
    z.object({
      id: id.optional(),
      name: text("the name", { min: 2, max: 60 }),
      blurb: text("the description", { max: 200 }),
      href: text("the link", { min: 1, max: 200 }),
      cover: z.string().max(60).default(""),
      tint: colour,
      active: flag,
    }),
    form
  );
  if (!p.ok) return p.state;
  const { id: existing, ...input } = p.data;
  const result = await saveCategory(call.ctx, call.actor, existing ?? null, input);
  if (!result.ok) return outcome(result, form, "");
  if (!existing) redirect(`/admin/categories/${result.category.id}?notice=created`);
  refresh();
  return done("Saved. The shop shows the change straight away.");
});

export const deleteCategoryAction = adminAction("catalogue:write", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteCategory(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  redirect("/admin/categories?notice=deleted");
});

export const moveCategoryAction = adminAction("catalogue:write", async (call, formData) => {
  const p = parse(z.object({ id, direction: z.enum(["up", "down"]) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await moveInOrder(call.ctx, call.actor, "categories", p.data.id, p.data.direction);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});
