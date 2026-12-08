import "server-only";
import { z } from "zod";
import { validateAddress } from "@/lib/commerce/checkout";
import type { SavedAddress } from "@/lib/commerce/orders";
import { isPhone, normalizePhone } from "@/lib/validation";
import { MIN_CUSTOMER_PASSWORD, burnPasswordTime, hashPassword, needsRehash, validatePassword, verifyPassword } from "../auth/password";
import { LIMITS, addressKey, clearLimit, consume, isLocked, recordFailure, purgeRateLimits } from "../auth/rate-limit";
import { consumeToken, issueToken, peekToken } from "../auth/one-time";
import { createSession, purgeExpired, revokeAllSessions } from "../auth/session";
import { newId } from "../auth/tokens";
import type { Ctx } from "../context";
import type { CustomerRecord } from "../db/schema";
import { writeAudit, type Actor } from "./audit";
import { loadSettings } from "./catalog";
import type { Result } from "./staff";

/**
 * Shopper accounts. Everything about staff accounts applies here too (hashed passwords, opaque sessions, lockouts, one-time
 * email links), with two differences: shoppers keep their session for weeks, and a shopper's email is not trusted until
 * they click the link we send. Until then guest orders with the same email are NOT shown in the account, so typing
 * somebody else's address at sign-up never reveals their orders.
 */

export interface CustomerUser {
  id: string;
  email: string;
  name: string;
  phone: string;
  emailVerified: boolean;
  newsletter: boolean;
  addresses: SavedAddress[];
  wishlist: string[];
  createdAt: string;
}

export const toCustomerUser = (c: CustomerRecord): CustomerUser => ({
  id: c.id,
  email: c.email,
  name: c.name,
  phone: c.phone,
  emailVerified: !!c.emailVerifiedAt,
  newsletter: c.newsletter,
  addresses: c.addresses,
  wishlist: c.wishlist,
  createdAt: c.createdAt,
});

export const customerActor = (c: Pick<CustomerRecord, "id" | "email">, ip?: string | null): Actor => ({ kind: "customer", id: c.id, label: c.email, ip: ip ?? null });

const email = z.email("Enter a valid email address.").transform((v) => v.trim().toLowerCase());
const name = z.string().trim().min(2, "Enter your name.").max(80, "That name is too long.");
const lower = (v: string) => v.trim().toLowerCase();

const VERIFY_TTL_MS = 48 * 3_600_000;
const RESET_TTL_MS = 60 * 60_000;
const MAX_ADDRESSES = 10;
const MAX_WISHLIST = 100;
const BAD_LOGIN = "That email and password do not match.";

const phoneOrEmpty = (v: string): string | null => {
  const t = v.trim();
  if (!t) return "";
  return isPhone(t) ? normalizePhone(t) : null;
};

/* ------------------------------------------------------------------------------------------------ mail */

async function sendMail(ctx: Ctx, mail: { to: string; subject: string; text: string; kind: string }) {
  try {
    await ctx.mailer.send(mail);
  } catch (error) {
    console.error(`[mail] could not queue "${mail.kind}"`, error);
  }
}

async function sendVerification(ctx: Ctx, customer: CustomerRecord): Promise<void> {
  const token = await issueToken(ctx, { purpose: "email-verify", subjectKind: "customer", subjectId: customer.id, ttlMs: VERIFY_TTL_MS });
  const settings = await loadSettings(ctx.db);
  await sendMail(ctx, {
    to: customer.email,
    kind: "email-verify",
    subject: `Confirm your email for ${settings.name}`,
    text: `Hi ${customer.name.split(/\s+/)[0]},\n\nConfirm your email address to finish setting up your account. The link works for 48 hours:\n\n${ctx.siteUrl}/verify-email?token=${token}\n\nOnce confirmed, orders you placed as a guest with this email appear in your account.\n\nIf you did not create an account, ignore this email.\n\n${settings.name}`,
  });
}

/* ------------------------------------------------------------------------------------------------ sign up and in */

export async function registerCustomer(
  ctx: Ctx,
  input: { name: string; email: string; phone?: string; password: string; newsletter?: boolean; ip?: string | null; userAgent?: string | null }
): Promise<Result<{ token: string; expiresAt: string; customer: CustomerUser }>> {
  const parsed = z.object({ email, name }).safeParse({ email: input.email, name: input.name });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, field: parsed.error.issues[0].path[0] as string };
  const phone = phoneOrEmpty(input.phone ?? "");
  if (phone === null) return { ok: false, error: "Enter a phone number like 0300 1234567, or leave it empty.", field: "phone" };
  const problem = validatePassword(input.password, { min: MIN_CUSTOMER_PASSWORD, email: parsed.data.email, name: parsed.data.name });
  if (problem) return { ok: false, error: problem, field: "password" };

  const ipKey = addressKey("register:ip", input.ip);
  for (const [key, rule] of [[ipKey, LIMITS.registerByIp], [`register:email:${parsed.data.email}`, LIMITS.registerByEmail]] as const) {
    if (!key) continue;
    if (!(await consume(ctx, key, rule)).allowed) return { ok: false, error: "Too many sign-up attempts. Please wait a while and try again." };
  }

  const now = ctx.now().toISOString();
  const record: CustomerRecord = {
    id: newId("cus"),
    email: parsed.data.email,
    name: parsed.data.name,
    phone,
    passwordHash: await hashPassword(input.password),
    passwordChangedAt: now,
    emailVerifiedAt: null,
    newsletter: input.newsletter === true,
    addresses: [],
    wishlist: [],
    disabled: false,
    lastLoginAt: now,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await ctx.db.insert("customers", record);
  } catch (error) {
    if ((error as Error).name === "UniqueViolation") return { ok: false, error: "There is already an account with that email. Log in, or reset your password if you have forgotten it.", field: "email" };
    throw error;
  }
  if (record.newsletter) await setNewsletter(ctx, record.email, true, "account");
  await sendVerification(ctx, record);
  const { token, session } = await createSession(ctx, { kind: "customer", subjectId: record.id, ip: input.ip, userAgent: input.userAgent });
  await writeAudit(ctx.db, customerActor(record, input.ip), { action: "customer.register", entity: "customer", entityId: record.id, summary: "Created an account" }, ctx.now());
  return { ok: true, token, expiresAt: session.expiresAt, customer: toCustomerUser(record) };
}

export type CustomerLogin = { ok: true; token: string; expiresAt: string; customer: CustomerUser } | { ok: false; error: string; retryAfterSec?: number };

export async function loginCustomer(ctx: Ctx, input: { email: string; password: string; ip?: string | null; userAgent?: string | null }): Promise<CustomerLogin> {
  const address = lower(input.email);
  const emailKey = `login:customer:email:${address}`;
  const ipKey = addressKey("login:customer:ip", input.ip);
  const keys = ipKey ? [emailKey, ipKey] : [emailKey];
  if (Math.random() < 0.02) void Promise.all([purgeExpired(ctx), purgeRateLimits(ctx)]).catch(() => {});

  for (const key of keys) {
    const locked = await isLocked(ctx, key);
    if (!locked.allowed) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil(locked.retryAfterSec / 60)} minute${locked.retryAfterSec > 60 ? "s" : ""}.`, retryAfterSec: locked.retryAfterSec };
  }
  const fail = async (): Promise<CustomerLogin> => {
    const [byEmail, byIp] = await Promise.all([recordFailure(ctx, emailKey, LIMITS.loginByEmail), ipKey ? recordFailure(ctx, ipKey, LIMITS.loginByIp) : { allowed: true, retryAfterSec: 0 }]);
    const locked = [byEmail, byIp].find((s) => !s.allowed);
    return locked ? { ok: false, error: `Too many attempts. Try again in ${Math.ceil(locked.retryAfterSec / 60)} minutes.`, retryAfterSec: locked.retryAfterSec } : { ok: false, error: BAD_LOGIN };
  };

  const customer = await ctx.db.findOne("customers", { email: address });
  if (!customer) {
    await burnPasswordTime(input.password);
    return fail();
  }
  // a disabled account gets the same answer as a wrong password, so it cannot be told apart from one that never existed
  if (!(await verifyPassword(input.password, customer.passwordHash)) || customer.disabled) return fail();

  await clearLimit(ctx, emailKey);
  const patch: Partial<CustomerRecord> = { lastLoginAt: ctx.now().toISOString() };
  if (needsRehash(customer.passwordHash)) patch.passwordHash = await hashPassword(input.password);
  const updated = await ctx.db.update("customers", customer.id, patch);
  const { token, session } = await createSession(ctx, { kind: "customer", subjectId: customer.id, ip: input.ip, userAgent: input.userAgent });
  return { ok: true, token, expiresAt: session.expiresAt, customer: toCustomerUser(updated) };
}

/* ------------------------------------------------------------------------------------------------ email verification */

export async function verifyCustomerEmail(ctx: Ctx, token: string): Promise<Result<{ email: string }>> {
  const row = await peekToken(ctx, "email-verify", "customer", token);
  const bad = { ok: false as const, error: "This link has expired or has already been used. Sign in and ask for a new one from your account." };
  if (!row) return bad;
  const now = ctx.now();
  const outcome = await ctx.db.transaction(async (tx) => {
    if (!(await consumeToken(tx, now, "email-verify", "customer", token))) return null;
    const customer = await tx.get("customers", row.subjectId);
    if (!customer || customer.disabled) return null;
    const updated = await tx.update("customers", customer.id, { emailVerifiedAt: customer.emailVerifiedAt ?? now.toISOString(), updatedAt: now.toISOString() });
    await writeAudit(tx, customerActor(updated), { action: "customer.verify-email", entity: "customer", entityId: updated.id, summary: "Confirmed their email address" }, now);
    return updated;
  });
  return outcome ? { ok: true, email: outcome.email } : bad;
}

export async function resendVerification(ctx: Ctx, customerId: string): Promise<Result> {
  const customer = await ctx.db.get("customers", customerId);
  if (!customer || customer.disabled) return { ok: false, error: "Please sign in again." };
  if (customer.emailVerifiedAt) return { ok: true };
  if (!(await consume(ctx, `verify:customer:${customer.id}`, { limit: 3, windowMs: 3_600_000 })).allowed) return { ok: false, error: "We already sent a few links. Please check your inbox and spam folder, or try again in an hour." };
  await sendVerification(ctx, customer);
  return { ok: true };
}

/* ------------------------------------------------------------------------------------------------ passwords */

/** Always answers the same way, so the form cannot be used to find out which emails have accounts. */
export async function requestCustomerPasswordReset(ctx: Ctx, input: { email: string; ip?: string | null }): Promise<void> {
  const address = lower(input.email);
  if (!z.email().safeParse(address).success) return;
  const ipRule = addressKey("reset:customer:ip", input.ip);
  const [byIp, byEmail] = await Promise.all([ipRule ? consume(ctx, ipRule, LIMITS.resetByIp) : { allowed: true, retryAfterSec: 0 }, consume(ctx, `reset:customer:email:${address}`, LIMITS.resetByEmail)]);
  if (!byIp.allowed || !byEmail.allowed) return;
  const customer = await ctx.db.findOne("customers", { email: address });
  if (!customer || customer.disabled) return;
  const token = await issueToken(ctx, { purpose: "password-reset", subjectKind: "customer", subjectId: customer.id, ttlMs: RESET_TTL_MS });
  const settings = await loadSettings(ctx.db);
  await sendMail(ctx, {
    to: customer.email,
    kind: "customer-password-reset",
    subject: `Reset your ${settings.name} password`,
    text: `Hi ${customer.name.split(/\s+/)[0]},\n\nSomeone asked to reset the password for your account. Choose a new one here within 1 hour:\n\n${ctx.siteUrl}/reset-password?token=${token}\n\nIf this was not you, ignore this email. Nothing changes until the link is used.\n\n${settings.name}`,
  });
}

export async function isCustomerResetTokenValid(ctx: Ctx, token: string | null | undefined): Promise<boolean> {
  return !!(await peekToken(ctx, "password-reset", "customer", token));
}

export async function resetCustomerPasswordWithToken(ctx: Ctx, input: { token: string; password: string }): Promise<Result> {
  const bad = { ok: false as const, error: "This link has expired or has already been used. Request a new one." };
  const row = await peekToken(ctx, "password-reset", "customer", input.token);
  if (!row) return bad;
  const customer = await ctx.db.get("customers", row.subjectId);
  if (!customer || customer.disabled) return bad;
  const problem = validatePassword(input.password, { min: MIN_CUSTOMER_PASSWORD, email: customer.email, name: customer.name });
  if (problem) return { ok: false, error: problem, field: "password" };
  const passwordHash = await hashPassword(input.password);
  const now = ctx.now();
  const used = await ctx.db.transaction(async (tx) => {
    if (!(await consumeToken(tx, now, "password-reset", "customer", input.token))) return false;
    // reading the emailed link proves control of the mailbox, so the address counts as confirmed too
    await tx.update("customers", customer.id, { passwordHash, passwordChangedAt: now.toISOString(), emailVerifiedAt: customer.emailVerifiedAt ?? now.toISOString(), updatedAt: now.toISOString() });
    return true;
  });
  if (!used) return bad;
  await revokeAllSessions(ctx, "customer", customer.id);
  await clearLimit(ctx, `login:customer:email:${customer.email}`);
  await writeAudit(ctx.db, customerActor(customer), { action: "customer.password.reset", entity: "customer", entityId: customer.id, summary: "Chose a new password from an emailed link" }, ctx.now());
  return { ok: true };
}

export async function changeCustomerPassword(ctx: Ctx, customerId: string, input: { current: string; next: string; keepSessionId?: string }): Promise<Result> {
  const record = await ctx.db.get("customers", customerId);
  if (!record || record.disabled) return { ok: false, error: "Please sign in again." };
  const key = `login:customer:email:${record.email}`;
  if (!(await isLocked(ctx, key)).allowed) return { ok: false, error: "Too many attempts. Try again later." };
  if (!(await verifyPassword(input.current, record.passwordHash))) {
    await recordFailure(ctx, key, LIMITS.loginByEmail);
    return { ok: false, error: "Your current password is not correct.", field: "current" };
  }
  const problem = validatePassword(input.next, { min: MIN_CUSTOMER_PASSWORD, email: record.email, name: record.name });
  if (problem) return { ok: false, error: problem, field: "next" };
  if (await verifyPassword(input.next, record.passwordHash)) return { ok: false, error: "Choose a password you have not used for this account.", field: "next" };
  const now = ctx.now().toISOString();
  await ctx.db.update("customers", record.id, { passwordHash: await hashPassword(input.next), passwordChangedAt: now, updatedAt: now });
  const revoked = await revokeAllSessions(ctx, "customer", record.id, input.keepSessionId);
  await writeAudit(ctx.db, customerActor(record), { action: "customer.password.change", entity: "customer", entityId: record.id, summary: `Changed password (${revoked} other session${revoked === 1 ? "" : "s"} signed out)` }, ctx.now());
  return { ok: true };
}

/* ------------------------------------------------------------------------------------------------ profile */

async function setNewsletter(ctx: Ctx, address: string, on: boolean, source: string): Promise<void> {
  const existing = await ctx.db.findOne("subscribers", { email: address });
  const now = ctx.now().toISOString();
  if (on) {
    if (!existing) await ctx.db.insert("subscribers", { id: newId("sub"), email: address, subscribedAt: now, source, unsubscribedAt: null });
    else if (existing.unsubscribedAt) await ctx.db.update("subscribers", existing.id, { unsubscribedAt: null, subscribedAt: now });
  } else if (existing && !existing.unsubscribedAt) {
    await ctx.db.update("subscribers", existing.id, { unsubscribedAt: now });
  }
}

export async function updateProfile(ctx: Ctx, customerId: string, input: { name: string; phone: string; newsletter: boolean }): Promise<Result<{ customer: CustomerUser }>> {
  const record = await ctx.db.get("customers", customerId);
  if (!record || record.disabled) return { ok: false, error: "Please sign in again." };
  const n = name.safeParse(input.name);
  if (!n.success) return { ok: false, error: n.error.issues[0].message, field: "name" };
  const phone = phoneOrEmpty(input.phone);
  if (phone === null) return { ok: false, error: "Enter a phone number like 0300 1234567, or leave it empty.", field: "phone" };
  const updated = await ctx.db.update("customers", record.id, { name: n.data, phone, newsletter: input.newsletter, updatedAt: ctx.now().toISOString() });
  if (input.newsletter !== record.newsletter) await setNewsletter(ctx, record.email, input.newsletter, "account");
  return { ok: true, customer: toCustomerUser(updated) };
}

/* ------------------------------------------------------------------------------------------------ addresses */

export interface AddressInput {
  id?: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  postalCode: string;
  isDefault: boolean;
}

export async function saveAddress(ctx: Ctx, customerId: string, input: AddressInput): Promise<Result<{ addresses: SavedAddress[] }>> {
  const record = await ctx.db.get("customers", customerId);
  if (!record || record.disabled) return { ok: false, error: "Please sign in again." };
  const form = { fullName: input.fullName.trim(), phone: normalizePhone(input.phone), line1: input.line1.trim(), line2: input.line2.trim(), city: input.city.trim(), province: input.province.trim(), postalCode: input.postalCode.trim() };
  const errors = validateAddress(form, "a");
  const first = Object.entries(errors)[0];
  if (first) return { ok: false, error: first[1] ?? "Check the address.", field: first[0].replace(/^a\./, "") };
  const existing = input.id ? record.addresses.find((a) => a.id === input.id) : undefined;
  if (input.id && !existing) return { ok: false, error: "We could not find that address." };
  if (!existing && record.addresses.length >= MAX_ADDRESSES) return { ok: false, error: `You can keep up to ${MAX_ADDRESSES} addresses. Remove one to add another.` };

  const saved: SavedAddress = {
    id: existing?.id ?? newId("adr"),
    label: input.label.trim().slice(0, 30) || "Home",
    isDefault: input.isDefault || record.addresses.length === 0,
    fullName: form.fullName.slice(0, 100),
    phone: form.phone,
    line1: form.line1.slice(0, 200),
    city: form.city.slice(0, 80),
    province: form.province.slice(0, 60),
    ...(form.line2 ? { line2: form.line2.slice(0, 200) } : {}),
    ...(form.postalCode ? { postalCode: form.postalCode.slice(0, 10) } : {}),
  };
  let addresses = existing ? record.addresses.map((a) => (a.id === saved.id ? saved : a)) : [...record.addresses, saved];
  if (saved.isDefault) addresses = addresses.map((a) => ({ ...a, isDefault: a.id === saved.id }));
  else if (!addresses.some((a) => a.isDefault)) addresses = addresses.map((a, i) => ({ ...a, isDefault: i === 0 }));
  await ctx.db.update("customers", record.id, { addresses, updatedAt: ctx.now().toISOString() });
  return { ok: true, addresses };
}

export async function removeAddress(ctx: Ctx, customerId: string, addressId: string): Promise<Result<{ addresses: SavedAddress[] }>> {
  const record = await ctx.db.get("customers", customerId);
  if (!record) return { ok: false, error: "Please sign in again." };
  let addresses = record.addresses.filter((a) => a.id !== addressId);
  if (addresses.length && !addresses.some((a) => a.isDefault)) addresses = addresses.map((a, i) => ({ ...a, isDefault: i === 0 }));
  await ctx.db.update("customers", record.id, { addresses, updatedAt: ctx.now().toISOString() });
  return { ok: true, addresses };
}

export async function makeDefaultAddress(ctx: Ctx, customerId: string, addressId: string): Promise<Result<{ addresses: SavedAddress[] }>> {
  const record = await ctx.db.get("customers", customerId);
  if (!record || !record.addresses.some((a) => a.id === addressId)) return { ok: false, error: "We could not find that address." };
  const addresses = record.addresses.map((a) => ({ ...a, isDefault: a.id === addressId }));
  await ctx.db.update("customers", record.id, { addresses, updatedAt: ctx.now().toISOString() });
  return { ok: true, addresses };
}

/* ------------------------------------------------------------------------------------------------ wishlist */

const cleanIds = (ids: unknown): string[] => [...new Set((Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 80))].slice(0, MAX_WISHLIST);

/** Adds ids (e.g. the ones hearted before signing in) to the saved wishlist. Existing order is kept; new ones go on the end. */
export async function mergeWishlist(ctx: Ctx, customerId: string, ids: unknown): Promise<string[]> {
  const record = await ctx.db.get("customers", customerId);
  if (!record) return [];
  const merged = cleanIds([...record.wishlist, ...cleanIds(ids)]);
  if (merged.length !== record.wishlist.length) await ctx.db.update("customers", record.id, { wishlist: merged, updatedAt: ctx.now().toISOString() });
  return merged;
}

export async function toggleWishlist(ctx: Ctx, customerId: string, productId: string): Promise<string[]> {
  const record = await ctx.db.get("customers", customerId);
  if (!record) return [];
  const has = record.wishlist.includes(productId);
  const next = has ? record.wishlist.filter((x) => x !== productId) : cleanIds([...record.wishlist, productId]);
  await ctx.db.update("customers", record.id, { wishlist: next, updatedAt: ctx.now().toISOString() });
  return next;
}

/** Saves or un-saves one product. Unlike a toggle it gives the same result however many times it is sent, so a repeated or late request cannot undo the shopper's last tap. */
export async function setWishlisted(ctx: Ctx, customerId: string, productId: string, wanted: boolean): Promise<string[]> {
  const record = await ctx.db.get("customers", customerId);
  if (!record) return [];
  if (typeof productId !== "string" || !productId || productId.length > 80) return record.wishlist;
  const has = record.wishlist.includes(productId);
  if (has === wanted) return record.wishlist;
  const next = wanted ? cleanIds([...record.wishlist, productId]) : record.wishlist.filter((x) => x !== productId);
  await ctx.db.update("customers", record.id, { wishlist: next, updatedAt: ctx.now().toISOString() });
  return next;
}

export async function clearWishlist(ctx: Ctx, customerId: string): Promise<void> {
  if (await ctx.db.get("customers", customerId)) await ctx.db.update("customers", customerId, { wishlist: [], updatedAt: ctx.now().toISOString() });
}

/* ------------------------------------------------------------------------------------------------ leaving */

/**
 * Deletes the account after the password is confirmed. Orders are accounting records, so they stay, detached from the
 * account (they can still be looked up with the order number and the email). Sign-ins everywhere end immediately.
 */
export async function deleteCustomerAccount(ctx: Ctx, customerId: string, password: string): Promise<Result> {
  const record = await ctx.db.get("customers", customerId);
  if (!record) return { ok: false, error: "Please sign in again." };
  const key = `login:customer:email:${record.email}`;
  if (!(await isLocked(ctx, key)).allowed) return { ok: false, error: "Too many attempts. Try again later." };
  if (!(await verifyPassword(password, record.passwordHash))) {
    await recordFailure(ctx, key, LIMITS.loginByEmail);
    return { ok: false, error: "That password is not correct.", field: "password" };
  }
  await ctx.db.transaction(async (tx) => {
    const orders = await tx.find("orders", { where: { customerId: record.id } });
    for (const o of orders) await tx.update("orders", o.id, { customerId: null });
    await tx.deleteWhere("sessions", { kind: "customer", subjectId: record.id });
    await tx.deleteWhere("tokens", { subjectKind: "customer", subjectId: record.id });
    await tx.delete("customers", record.id);
    await writeAudit(tx, { kind: "customer", id: record.id, label: record.email }, { action: "customer.delete", entity: "customer", entityId: record.id, summary: "Deleted their account" }, ctx.now());
  });
  await setNewsletter(ctx, record.email, false, "account");
  return { ok: true };
}
