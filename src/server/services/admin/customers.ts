import "server-only";
import { revokeAllSessions } from "../../auth/session";
import type { Ctx } from "../../context";
import type { CustomerRecord, OrderRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { writeAudit, type Actor } from "../audit";
import { requestCustomerPasswordReset, resendVerification } from "../customers";
import type { Result } from "../staff";

/** Shoppers with an account, from the shop's side. Passwords and sessions are never shown; support can switch an account off or send a reset link. */

export interface CustomerRow {
  customer: CustomerRecord;
  orders: number;
  /** value of orders that were not cancelled */
  spent: number;
  lastOrderAt: string | null;
}

const tally = (orders: OrderRecord[]) => ({
  orders: orders.length,
  spent: orders.filter((o) => o.status !== "cancelled").reduce((n, o) => n + o.total, 0),
  lastOrderAt: orders.reduce<string | null>((latest, o) => (!latest || o.createdAt > latest ? o.createdAt : latest), null),
});

export async function listCustomers(db: Reader, query: { q?: string; filter?: "all" | "unverified" | "disabled" | "newsletter"; page?: number; perPage?: number } = {}): Promise<{ rows: CustomerRow[]; total: number }> {
  const [customers, orders] = await Promise.all([db.find("customers", { sort: { by: "createdAt", dir: "desc" } }), db.find("orders")]);
  const byKey = new Map<string, OrderRecord[]>();
  for (const o of orders) {
    for (const key of new Set([o.customerId ? `id:${o.customerId}` : "", `email:${o.customer.email.toLowerCase()}`].filter(Boolean))) byKey.set(key, [...(byKey.get(key) ?? []), o]);
  }
  const q = (query.q ?? "").trim().toLowerCase();
  const filtered = customers.filter((c) => {
    if (query.filter === "unverified" && c.emailVerifiedAt) return false;
    if (query.filter === "disabled" && !c.disabled) return false;
    if (query.filter === "newsletter" && !c.newsletter) return false;
    return !q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q);
  });
  const perPage = Math.max(1, query.perPage ?? 25);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  const rows = filtered.slice(start, start + perPage).map((customer): CustomerRow => {
    const mine = new Map<string, OrderRecord>();
    for (const o of [...(byKey.get(`id:${customer.id}`) ?? []), ...(byKey.get(`email:${customer.email}`) ?? [])]) mine.set(o.id, o);
    return { customer, ...tally([...mine.values()]) };
  });
  return { rows, total: filtered.length };
}

export async function setCustomerDisabled(ctx: Ctx, actor: Actor, id: string, disabled: boolean): Promise<Result> {
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx): Promise<Result> => {
    const customer = await tx.get("customers", id);
    if (!customer) return { ok: false, error: "That account no longer exists." };
    if (customer.disabled === disabled) return { ok: true };
    await tx.update("customers", id, { disabled, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: disabled ? "customer.disable" : "customer.enable", entity: "customer", entityId: id, summary: `${disabled ? "Switched off" : "Switched on"} the account of ${customer.email}` }, now);
    return { ok: true };
  });
  if (result.ok && disabled) await revokeAllSessions(ctx, "customer", id);
  return result;
}

export async function signOutCustomerEverywhere(ctx: Ctx, actor: Actor, id: string): Promise<Result<{ ended: number }>> {
  const customer = await ctx.db.get("customers", id);
  if (!customer) return { ok: false, error: "That account no longer exists." };
  const ended = await revokeAllSessions(ctx, "customer", id);
  await writeAudit(ctx.db, actor, { action: "customer.signout", entity: "customer", entityId: id, summary: `Signed ${customer.email} out of ${ended} ${ended === 1 ? "device" : "devices"}` }, ctx.now());
  return { ok: true, ended };
}

export async function sendCustomerResetLink(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const customer = await ctx.db.get("customers", id);
  if (!customer) return { ok: false, error: "That account no longer exists." };
  if (customer.disabled) return { ok: false, error: "The account is switched off. Switch it on first." };
  await requestCustomerPasswordReset(ctx, { email: customer.email });
  await writeAudit(ctx.db, actor, { action: "customer.reset-link", entity: "customer", entityId: id, summary: `Sent a password reset link to ${customer.email}` }, ctx.now());
  return { ok: true };
}

export async function sendCustomerVerification(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const customer = await ctx.db.get("customers", id);
  if (!customer) return { ok: false, error: "That account no longer exists." };
  if (customer.emailVerifiedAt) return { ok: false, error: "This email is already verified." };
  const result = await resendVerification(ctx, id);
  if (result.ok) await writeAudit(ctx.db, actor, { action: "customer.verify-link", entity: "customer", entityId: id, summary: `Sent a verification link to ${customer.email}` }, ctx.now());
  return result;
}
