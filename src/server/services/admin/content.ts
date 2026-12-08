import "server-only";
import { isInternalHref } from "@/lib/markdown";
import { TEMPLATE_PLACEHOLDERS } from "@/lib/template";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import type { FaqRecord, PageRecord, PageSection, TestimonialRecord } from "../../db/schema";
import { writeAudit, type Actor } from "../audit";
import type { Result } from "../staff";

/** The editable words on the site: customer lines, the FAQ and the policy pages. */

const fail = (error: string, field?: string): { ok: false; error: string; field?: string } => ({ ok: false, error, field });
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const line = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Placeholders written like {{this}} that the site does not know, so a typo is caught on save and not by a customer. */
export function unknownPlaceholders(...parts: string[]): string[] {
  const known = new Set<string>(TEMPLATE_PLACEHOLDERS);
  const found = new Set<string>();
  for (const part of parts) for (const m of part.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) if (!known.has(m[1])) found.add(m[1]);
  return [...found];
}

const placeholderError = (names: string[]) => `The text uses {{${names[0]}}}, which the site does not know. Remove it or pick one from the list.`;

/** Moves an item up or down in a list ordered by `sortOrder`, renumbering as it goes. */
async function reorder<K extends "testimonials" | "faq">(ctx: Ctx, actor: Actor, collection: K, id: string, direction: "up" | "down", action: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const rows = (await tx.find(collection)) as (TestimonialRecord | FaqRecord)[];
    rows.sort((a, b) => a.sortOrder - b.sortOrder);
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) return fail("That item no longer exists.");
    // in the FAQ, moving only makes sense among the entries of the same heading
    const peers = collection === "faq" ? rows.filter((r) => (r as FaqRecord).group === (rows[i] as FaqRecord).group) : rows;
    const pi = peers.findIndex((r) => r.id === id);
    const target = peers[direction === "up" ? pi - 1 : pi + 1];
    if (!target) return { ok: true };
    const a = rows.indexOf(rows[i]);
    const b = rows.indexOf(target);
    [rows[a], rows[b]] = [rows[b], rows[a]];
    for (const [index, row] of rows.entries()) if (row.sortOrder !== (index + 1) * 10) await tx.update(collection, row.id, { sortOrder: (index + 1) * 10 } as never);
    await writeAudit(tx, actor, { action, entity: collection === "faq" ? "faq" : "testimonial", entityId: id, summary: `Moved an item ${direction}` }, now);
    return { ok: true };
  });
}

/* ------------------------------------------------------------------------------------------------ testimonials */

export interface TestimonialInput {
  quote: string;
  name: string;
  city: string;
  scent: string;
  isSample: boolean;
  published: boolean;
}

export async function saveTestimonial(ctx: Ctx, actor: Actor, id: string | null, input: TestimonialInput): Promise<Result<{ testimonial: TestimonialRecord }>> {
  const quote = text(input.quote, 400);
  const name = line(input.name, 60);
  if (!quote) return fail("Write what the customer said.", "quote");
  if (!name) return fail("Enter the customer’s name or initials.", "name");
  const now = ctx.now();
  const nowIso = now.toISOString();
  const fields = { quote, name, city: line(input.city, 60), scent: line(input.scent, 60), isSample: input.isSample, published: input.published };
  return ctx.db.transaction(async (tx): Promise<Result<{ testimonial: TestimonialRecord }>> => {
    if (id) {
      if (!(await tx.get("testimonials", id))) return fail("That line no longer exists.");
      const testimonial = await tx.update("testimonials", id, { ...fields, updatedAt: nowIso });
      await writeAudit(tx, actor, { action: "testimonial.update", entity: "testimonial", entityId: id, summary: `Updated the line from ${name}` }, now);
      return { ok: true, testimonial };
    }
    const all = await tx.find("testimonials");
    const testimonial = await tx.insert("testimonials", { id: newId("tst"), ...fields, sortOrder: all.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 10, createdAt: nowIso, updatedAt: nowIso });
    await writeAudit(tx, actor, { action: "testimonial.create", entity: "testimonial", entityId: testimonial.id, summary: `Added a line from ${name}` }, now);
    return { ok: true, testimonial };
  });
}

export async function deleteTestimonial(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const current = await tx.get("testimonials", id);
    if (!current) return fail("That line no longer exists.");
    await tx.delete("testimonials", id);
    await writeAudit(tx, actor, { action: "testimonial.delete", entity: "testimonial", entityId: id, summary: `Deleted the line from ${current.name}` }, now);
    return { ok: true };
  });
}

export const moveTestimonial = (ctx: Ctx, actor: Actor, id: string, direction: "up" | "down") => reorder(ctx, actor, "testimonials", id, direction, "testimonial.reorder");

/* ------------------------------------------------------------------------------------------------ FAQ */

export interface FaqInput {
  group: string;
  q: string;
  a: string;
  linkLabel: string;
  linkHref: string;
  published: boolean;
}

export async function saveFaq(ctx: Ctx, actor: Actor, id: string | null, input: FaqInput): Promise<Result<{ faq: FaqRecord }>> {
  const group = line(input.group, 60);
  const q = line(input.q, 200);
  const a = text(input.a, 2000);
  if (!group) return fail("Choose the heading it sits under.", "group");
  if (!q) return fail("Write the question.", "q");
  if (!a) return fail("Write the answer.", "a");
  const linkHref = line(input.linkHref, 200);
  const linkLabel = line(input.linkLabel, 40);
  if (linkHref && !isInternalHref(linkHref)) return fail("The link must start with / and stay inside the shop.", "linkHref");
  if (linkHref && !linkLabel) return fail("Give the link a label, like “Track an order”.", "linkLabel");
  const unknown = unknownPlaceholders(q, a);
  if (unknown.length) return fail(placeholderError(unknown), "a");
  const now = ctx.now();
  const fields = { group, q, a, linkLabel: linkHref ? linkLabel : "", linkHref, published: input.published };
  return ctx.db.transaction(async (tx): Promise<Result<{ faq: FaqRecord }>> => {
    if (id) {
      if (!(await tx.get("faq", id))) return fail("That question no longer exists.");
      const faq = await tx.update("faq", id, { ...fields, updatedAt: now.toISOString() });
      await writeAudit(tx, actor, { action: "faq.update", entity: "faq", entityId: id, summary: `Updated the FAQ “${q.slice(0, 60)}”` }, now);
      return { ok: true, faq };
    }
    const all = await tx.find("faq");
    const faq = await tx.insert("faq", { id: newId("faq"), ...fields, sortOrder: all.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 10, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: "faq.create", entity: "faq", entityId: faq.id, summary: `Added the FAQ “${q.slice(0, 60)}”` }, now);
    return { ok: true, faq };
  });
}

export async function deleteFaq(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const current = await tx.get("faq", id);
    if (!current) return fail("That question no longer exists.");
    await tx.delete("faq", id);
    await writeAudit(tx, actor, { action: "faq.delete", entity: "faq", entityId: id, summary: `Deleted the FAQ “${current.q.slice(0, 60)}”` }, now);
    return { ok: true };
  });
}

export const moveFaq = (ctx: Ctx, actor: Actor, id: string, direction: "up" | "down") => reorder(ctx, actor, "faq", id, direction, "faq.reorder");

/* ------------------------------------------------------------------------------------------------ policy pages */

export interface PageInput {
  title: string;
  intro: string;
  updatedLabel: string;
  sample: boolean;
  sections: { id?: string; title: string; body: string }[];
}

/** Edits one of the existing text pages (shipping, returns, privacy, terms). The address of a page does not change. */
export async function savePage(ctx: Ctx, actor: Actor, id: string, input: PageInput): Promise<Result<{ page: PageRecord }>> {
  const title = line(input.title, 100);
  if (!title) return fail("The page needs a title.", "title");
  const sections: PageSection[] = input.sections
    .map((s) => ({ id: s.id && /^[a-z0-9_-]{1,40}$/i.test(s.id) ? s.id : newId("sec"), title: line(s.title, 100), body: text(s.body, 8000) }))
    .filter((s) => s.title || s.body);
  if (!sections.length) return fail("Add at least one section.", "sections");
  if (sections.some((s) => !s.title)) return fail("Every section needs a heading.", "sections");
  if (sections.some((s) => !s.body)) return fail("Every section needs some text.", "sections");
  const intro = text(input.intro, 400);
  const unknown = unknownPlaceholders(title, intro, ...sections.flatMap((s) => [s.title, s.body]));
  if (unknown.length) return fail(placeholderError(unknown), "sections");
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ page: PageRecord }>> => {
    if (!(await tx.get("pages", id))) return fail("That page does not exist.");
    const page = await tx.update("pages", id, { title, intro, sections, updatedLabel: line(input.updatedLabel, 40), sample: input.sample, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: "page.update", entity: "page", entityId: id, summary: `Edited the “${title}” page` }, now);
    return { ok: true, page };
  });
}
