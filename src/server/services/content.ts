import "server-only";
import { fillTemplate, settingsVars, type TemplateVars } from "@/lib/template";
import { slugify } from "@/lib/slug";
import type { FaqRecord, PageRecord, TestimonialRecord } from "../db/schema";
import type { Reader } from "../db/types";
import { loadSettings } from "./catalog";

/**
 * Read side of the editable copy: the FAQ, the policy pages and the customer lines. Text may use {{placeholders}} that
 * are filled from the live settings, so a change to a delivery fee or the return window shows up in every sentence that
 * mentions it. Unpublished items never leave this module.
 */

export interface PublicFaqItem {
  id: string;
  q: string;
  a: string;
  linkLabel: string;
  linkHref: string;
}
export interface PublicFaqGroup {
  id: string;
  title: string;
  items: PublicFaqItem[];
}

export interface PublicPage {
  id: string;
  title: string;
  intro: string;
  sections: { id: string; title: string; body: string }[];
  updatedLabel: string;
  sample: boolean;
}

export interface PublicTestimonial {
  id: string;
  quote: string;
  name: string;
  city: string;
  scent: string;
  isSample: boolean;
}

const bySort = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder;

/** FAQ entries grouped under their headings, in the order the groups first appear. */
export function buildFaqGroups(rows: FaqRecord[], vars: TemplateVars): PublicFaqGroup[] {
  const groups = new Map<string, PublicFaqGroup>();
  for (const r of rows.filter((x) => x.published).sort(bySort)) {
    let g = groups.get(r.group);
    if (!g) {
      g = { id: slugify(r.group) || `group-${groups.size + 1}`, title: r.group, items: [] };
      groups.set(r.group, g);
    }
    g.items.push({ id: r.id, q: fillTemplate(r.q, vars), a: fillTemplate(r.a, vars), linkLabel: r.linkLabel, linkHref: r.linkHref });
  }
  return [...groups.values()];
}

export async function loadFaq(db: Reader): Promise<PublicFaqGroup[]> {
  const [rows, settings] = await Promise.all([db.find("faq"), loadSettings(db)]);
  return buildFaqGroups(rows, settingsVars(settings));
}

export function buildPage(r: PageRecord, vars: TemplateVars): PublicPage {
  return {
    id: r.id,
    title: fillTemplate(r.title, vars),
    intro: fillTemplate(r.intro, vars),
    sections: r.sections.map((s) => ({ id: s.id, title: fillTemplate(s.title, vars), body: fillTemplate(s.body, vars) })),
    updatedLabel: r.updatedLabel,
    sample: r.sample,
  };
}

/** A policy page by slug (shipping, returns, privacy, terms, ...), or null when there is none. */
export async function loadPage(db: Reader, slug: string): Promise<PublicPage | null> {
  const [row, settings] = await Promise.all([db.get("pages", slug), loadSettings(db)]);
  return row ? buildPage(row, settingsVars(settings)) : null;
}

export function buildTestimonials(rows: TestimonialRecord[]): PublicTestimonial[] {
  return rows
    .filter((r) => r.published)
    .sort(bySort)
    .map((r) => ({ id: r.id, quote: r.quote, name: r.name, city: r.city, scent: r.scent, isSample: r.isSample }));
}

export async function loadTestimonials(db: Reader): Promise<PublicTestimonial[]> {
  return buildTestimonials(await db.find("testimonials"));
}
