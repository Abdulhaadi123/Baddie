import "server-only";
import * as z from "zod";
import { SECRET_FIELD, type FormState } from "@/lib/form-state";

/**
 * Helpers shared by the Server Actions. The pattern is always the same:
 *   1. `readForm(formData)` -> a plain object (repeated fields become arrays),
 *   2. `parse(schema, form, formData)` -> typed data, or a `FormState` listing what is wrong,
 *   3. call a service function, and answer with `done(...)` or `fail(...)`.
 */
export type FormObject = Record<string, string | string[]>;

export function readForm(fd: FormData): FormObject {
  const out: FormObject = {};
  for (const [key, value] of fd.entries()) {
    if (typeof value !== "string" || key.startsWith("$ACTION")) continue;
    const existing = out[key];
    out[key] = existing === undefined ? value : Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return out;
}

/** What was typed, safe to send back: no passwords or tokens. */
export function echo(form: FormObject): Record<string, string | string[]> {
  return Object.fromEntries(Object.entries(form).filter(([k]) => !SECRET_FIELD.test(k)));
}

export function fail(error: string, form?: FormObject, fieldErrors?: Record<string, string>): FormState {
  return { ok: false, error, fieldErrors, values: form ? echo(form) : undefined };
}

export function done(message: string, extra?: Partial<FormState>): FormState {
  return { ok: true, message, ...extra };
}

/** Turns a service's answer into what the form shows: the message on success, the problem (beside its field when it names one) otherwise. */
export function outcome(result: { ok: true } | { ok: false; error: string; field?: string }, form: FormObject, message: string): FormState {
  return result.ok ? done(message) : fail(result.error, form, result.field ? { [result.field]: result.error } : undefined);
}

export function parse<T extends z.ZodType>(schema: T, form: FormObject): { ok: true; data: z.infer<T> } | { ok: false; state: FormState } {
  const result = schema.safeParse(form);
  if (result.success) return { ok: true, data: result.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const count = Object.keys(fieldErrors).length;
  return { ok: false, state: { ok: false, error: count ? `Please fix ${count === 1 ? "the highlighted field" : `the ${count} highlighted fields`}.` : result.error.issues[0]?.message ?? "That did not look right.", fieldErrors, values: echo(form) } };
}

/* ---- small schema pieces -------------------------------------------------------------------------------------- */

/** Trimmed text with a length range. Empty is allowed unless `min` says otherwise. */
export const text = (label: string, { min = 0, max = 200 }: { min?: number; max?: number } = {}) =>
  z
    .string({ error: `Enter ${label}.` })
    .trim()
    .min(min, min <= 1 ? `Enter ${label}.` : `${label[0].toUpperCase()}${label.slice(1)} needs at least ${min} characters.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} must be at most ${max} characters.`);

/** A checkbox: present means on. */
export const flag = z.preprocess((v) => v === "on" || v === "true" || v === "1" || (Array.isArray(v) && v.includes("on")), z.boolean());

/** Text from a form box to a number. A blank box is "not given" (undefined), so optional numbers do not silently become 0. */
const wholeFromText = (v: unknown) => {
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const n = Number(v.replace(/[,\s_]/g, ""));
  return Number.isFinite(n) ? n : v;
};

const wholeRange = (label: string, { min = 0, max = 10_000_000 }: { min?: number; max?: number }) =>
  z
    .number({ error: `Enter ${label} as a number.` })
    .int(`${label[0].toUpperCase()}${label.slice(1)} must be a whole number.`)
    .min(min, `${label[0].toUpperCase()}${label.slice(1)} cannot be below ${min}.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} cannot be above ${max.toLocaleString("en-PK")}.`);

/** A whole number from text. A blank box is an error ("Enter the price as a number"); use `optionalWhole` when it may be left empty. */
export const whole = (label: string, range: { min?: number; max?: number } = {}) => z.preprocess(wholeFromText, wholeRange(label, range));

/**
 * A whole number that may be left blank (a sale price, a usage limit): blank gives `undefined`, anything else must be a valid number.
 * Do not write `whole(...).optional()` for this. The blank box is turned into `undefined` before the number check, and
 * an `.optional()` placed outside would already have looked at the original empty string, so it would not help.
 */
export const optionalWhole = (label: string, range: { min?: number; max?: number } = {}) => z.preprocess(wholeFromText, wholeRange(label, range).optional());

/** Zero or more values of the same field (checkbox groups, multi-selects). */
export const many = <T extends z.ZodType>(item: T) => z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(item));

/** A list typed one item per line or separated by commas. Empty entries and repeats are dropped. */
export const listField = (label: string, { max, each, split }: { max: number; each: number; split: RegExp }) =>
  z
    .string({ error: `Enter ${label}.` })
    .default("")
    .transform((s) => [...new Set(s.split(split).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(each, `Each entry in ${label} must be at most ${each} characters.`)).max(max, `${label[0].toUpperCase()}${label.slice(1)} can have at most ${max} entries.`));

/** A value sent as JSON by a row editor (sizes, set contents, pictures, page sections). Unreadable JSON becomes a field error rather than a crash. */
export const jsonField = <T extends z.ZodType>(label: string, schema: T, empty: unknown) =>
  z
    .string()
    .optional()
    .transform((raw, ctx): unknown => {
      if (raw === undefined || raw.trim() === "") return empty;
      try {
        return JSON.parse(raw);
      } catch {
        ctx.issues.push({ code: "custom", message: `The ${label} could not be read. Reload the page and try again.`, input: raw });
        return z.NEVER;
      }
    })
    .pipe(schema);

/** A date typed into <input type="date"> (YYYY-MM-DD), or empty for "none". Returned as an ISO timestamp at the shop's midnight. */
export const dateOrNull = (label: string, endOfDay = false) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .union([z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `Choose ${label} from the calendar.`)])
      .transform((v) => (v === null ? null : new Date(`${v}T${endOfDay ? "23:59:59" : "00:00:00"}+05:00`).toISOString()))
  );
