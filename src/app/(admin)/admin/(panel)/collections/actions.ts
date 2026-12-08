"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteCollection, moveInOrder, saveCollection } from "@/server/services/admin/catalog";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, many, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);
const colour = z.string({ error: "Choose a colour." }).trim().regex(/^#[0-9a-fA-F]{6}$/, "Choose a colour.");

export const saveCollectionAction = adminAction("catalogue:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(
    z.object({
      id: id.optional(),
      name: text("the name", { min: 2, max: 60 }),
      tagline: text("the tagline", { max: 120 }),
      blurb: text("the description", { max: 400 }),
      productIds: many(z.string().min(1).max(60)),
      cover: z.string().max(60).default(""),
      tint: colour,
      active: flag,
    }),
    form
  );
  if (!p.ok) return p.state;
  const { id: existing, ...input } = p.data;
  const result = await saveCollection(call.ctx, call.actor, existing ?? null, input);
  if (!result.ok) return outcome(result, form, "");
  if (!existing) redirect(`/admin/collections/${result.collection.id}?notice=created`);
  refresh();
  return done("Saved. The shop shows the change straight away.");
});

export const deleteCollectionAction = adminAction("catalogue:write", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteCollection(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  redirect("/admin/collections?notice=deleted");
});

export const moveCollectionAction = adminAction("catalogue:write", async (call, formData) => {
  const p = parse(z.object({ id, direction: z.enum(["up", "down"]) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await moveInOrder(call.ctx, call.actor, "collections", p.data.id, p.data.direction);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});
