import "server-only";
import { CONTACT_TOPICS, validateContact, type ContactInput } from "@/lib/contact";
import { isEmail, normalizePhone } from "@/lib/validation";
import { LIMITS, addressKey, consume } from "../auth/rate-limit";
import { newId } from "../auth/tokens";
import type { Ctx } from "../context";
import type { MessageRecord, SubscriberRecord } from "../db/schema";
import { loadSettings } from "./catalog";

/**
 * What visitors send us without ordering anything: contact messages and newsletter sign-ups. Both are stored in the
 * database (the admin panel lists them), limited per address and per email, and both have a hidden field only bots fill in.
 */

export type Submission = { ok: true } | { ok: false; error?: string; errors?: Record<string, string>; retryAfterSec?: number };

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const TOO_MANY = "Too many messages from this connection. Please wait a little and try again, or use one of the other ways to reach us.";

export async function submitContact(ctx: Ctx, raw: Partial<ContactInput> & { website?: string }, ip: string | null): Promise<Submission> {
  // a person never fills in the hidden field, so pretend it worked and keep nothing
  if (typeof raw.website === "string" && raw.website.trim()) return { ok: true };

  const input: ContactInput = {
    name: clean(raw.name, 120),
    email: clean(raw.email, 200).toLowerCase(),
    phone: clean(raw.phone, 40),
    topic: clean(raw.topic, 40),
    order: clean(raw.order, 40),
    message: clean(raw.message, 2000),
  };
  const errors = validateContact(input);
  if (!CONTACT_TOPICS.some((t) => t.id === input.topic)) errors.topic = "Choose what your message is about.";
  if (Object.keys(errors).length) return { ok: false, errors };

  const ipRule = addressKey("contact:ip", ip);
  for (const [key, rule] of [[ipRule, LIMITS.contactByIp], [`contact:email:${input.email}`, LIMITS.contactByEmail]] as const) {
    if (!key) continue;
    const state = await consume(ctx, key, rule);
    if (!state.allowed) return { ok: false, error: TOO_MANY, retryAfterSec: state.retryAfterSec };
  }

  const record: MessageRecord = {
    id: newId("msg"),
    at: ctx.now().toISOString(),
    name: input.name,
    email: input.email,
    phone: input.phone ? normalizePhone(input.phone) : "",
    topic: input.topic,
    orderRef: input.order.toUpperCase(),
    message: input.message,
    status: "new",
    note: "",
    ip,
  };
  await ctx.db.insert("messages", record);

  // tell the shop a message arrived; the message is already safe in the database, so a mail problem is not the visitor's problem
  try {
    const settings = await loadSettings(ctx.db);
    const topic = CONTACT_TOPICS.find((t) => t.id === input.topic)?.label ?? input.topic;
    await ctx.mailer.send({
      to: settings.email,
      kind: "contact-message",
      subject: `New message from ${input.name}: ${topic}`,
      text: [
        `From: ${input.name} <${input.email}>`,
        ...(input.phone ? [`Phone: ${input.phone}`] : []),
        ...(input.order ? [`Order: ${input.order}`] : []),
        `About: ${topic}`,
        "",
        input.message,
        "",
        `Open it in the admin panel: ${ctx.siteUrl}/admin/messages`,
      ].join("\n"),
    });
  } catch (error) {
    console.error("[contact] could not queue the notification email", error);
  }
  return { ok: true };
}

export async function subscribeToNewsletter(ctx: Ctx, raw: { email?: unknown; source?: unknown; website?: unknown }, ip: string | null): Promise<Submission> {
  if (typeof raw.website === "string" && raw.website.trim()) return { ok: true };
  const email = clean(raw.email, 200).toLowerCase();
  if (!isEmail(email)) return { ok: false, errors: { email: "Enter a valid email, like you@example.com." } };
  const source = clean(raw.source, 40) || "site";

  const ipRule = addressKey("newsletter:ip", ip);
  for (const [key, rule] of [[ipRule, LIMITS.newsletterByIp], [`newsletter:email:${email}`, LIMITS.newsletterByEmail]] as const) {
    if (!key) continue;
    const state = await consume(ctx, key, rule);
    if (!state.allowed) return { ok: false, error: "Too many attempts. Please try again later.", retryAfterSec: state.retryAfterSec };
  }

  // signing up twice is not an error and does not reveal whether the address was already on the list
  const existing = await ctx.db.findOne("subscribers", { email });
  const now = ctx.now().toISOString();
  if (!existing) {
    const record: SubscriberRecord = { id: newId("sub"), email, subscribedAt: now, source, unsubscribedAt: null };
    await ctx.db.insert("subscribers", record);
  } else if (existing.unsubscribedAt) {
    await ctx.db.update("subscribers", existing.id, { unsubscribedAt: null, subscribedAt: now });
  }
  return { ok: true };
}
