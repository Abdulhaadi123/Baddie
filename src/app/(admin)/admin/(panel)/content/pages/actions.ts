"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { savePage } from "@/server/services/admin/content";
import { adminAction } from "@/server/web/action";
import { flag, jsonField, outcome, parse, readForm, text } from "@/server/web/form";

const section = z.object({
  id: z.string().trim().max(40).optional(),
  title: z.string().trim().max(100, "A section heading must be at most 100 characters."),
  body: z.string().trim().max(8000, "A section can hold at most 8,000 characters."),
});

const schema = z.object({
  id: z.string().min(1).max(40),
  title: text("the page title", { min: 1, max: 100 }),
  intro: text("the introduction", { max: 400 }),
  updatedLabel: text("the update date", { max: 40 }),
  sample: flag,
  sections: jsonField("sections", z.array(section).max(30, "A page can have at most 30 sections."), []),
});

export const savePageAction = adminAction("content:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(schema, form);
  if (!p.ok) return p.state;
  const { id, ...input } = p.data;
  const result = await savePage(call.ctx, call.actor, id, input);
  if (!result.ok) return outcome(result, form, "");
  refresh();
  redirect("/admin/content/pages?notice=saved");
});
