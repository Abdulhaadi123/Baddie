import "server-only";
import * as z from "zod";
import { LIMITS, addressKey, clearLimit, consume, isLocked, purgeRateLimits, recordFailure } from "../auth/rate-limit";
import { consumeToken, issueToken, peekToken } from "../auth/one-time";
import { MIN_STAFF_PASSWORD, burnPasswordTime, hashPassword, needsRehash, validatePassword, verifyPassword } from "../auth/password";
import { createSession, purgeExpired, revokeAllSessions } from "../auth/session";
import { newId, randomToken } from "../auth/tokens";
import type { Ctx } from "../context";
import type { StaffRecord, StaffRole } from "../db/schema";
import { writeAudit, type Actor } from "./audit";

/**
 * Admin-panel accounts: sign in, change or reset a password, and (for owners) invite and manage colleagues.
 * Every function takes the context first and returns plain data; the web layer turns results into cookies and redirects.
 */

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  mustChangePassword: boolean;
  disabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export const toStaffUser = (r: StaffRecord): StaffUser => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role,
  mustChangePassword: r.mustChangePassword,
  disabled: r.disabled,
  lastLoginAt: r.lastLoginAt,
  createdAt: r.createdAt,
});

export const staffActor = (s: Pick<StaffUser, "id" | "name" | "email" | "role">, ip?: string | null): Actor => ({
  kind: "staff",
  id: s.id,
  label: `${s.name} <${s.email}>`,
  role: s.role,
  ip: ip ?? null,
});

// trimmed before it is checked: an address pasted with a space or a line break at the end (from a form, a secrets file or the command line) is still the address
const email = z.string().trim().pipe(z.email("Enter a valid email address.")).transform((v) => v.toLowerCase());
const name = z.string().trim().min(2, "Enter a name.").max(80, "That name is too long.");

const RESET_TTL_MS = 60 * 60_000;
const INVITE_TTL_MS = 72 * 3_600_000;
const BAD_LOGIN = "That email and password do not match.";

const lowerEmail = (v: string) => v.trim().toLowerCase();

/* ------------------------------------------------------------------------------------------------ sign in */

export type LoginResult =
  | { ok: true; token: string; sessionId: string; staff: StaffUser }
  | { ok: false; error: string; retryAfterSec?: number };

export async function loginStaff(ctx: Ctx, input: { email: string; password: string; ip?: string | null; userAgent?: string | null }): Promise<LoginResult> {
  const address = lowerEmail(input.email);
  const emailKey = `login:staff:email:${address}`;
  const ipKey = addressKey("login:staff:ip", input.ip);
  const keys = ipKey ? [emailKey, ipKey] : [emailKey];

  if (Math.random() < 0.02) void Promise.all([purgeExpired(ctx), purgeRateLimits(ctx)]).catch(() => {});

  for (const key of keys) {
    const locked = await isLocked(ctx, key);
    if (!locked.allowed) {
      return { ok: false, error: `Too many sign-in attempts. Try again in ${Math.ceil(locked.retryAfterSec / 60)} minute${locked.retryAfterSec > 60 ? "s" : ""}.`, retryAfterSec: locked.retryAfterSec };
    }
  }

  const fail = async (reason: string, staff?: StaffRecord): Promise<LoginResult> => {
    const [byEmail, byIp] = await Promise.all([recordFailure(ctx, emailKey, LIMITS.loginByEmail), ipKey ? recordFailure(ctx, ipKey, LIMITS.loginByIp) : { allowed: true, retryAfterSec: 0 }]);
    await writeAudit(
      ctx.db,
      staff ? staffActor(staff, input.ip) : { kind: "system", id: null, label: `Unknown <${address.slice(0, 120)}>`, ip: input.ip ?? null },
      { action: "auth.login.failed", entity: "staff", entityId: staff?.id, summary: `Failed admin sign-in (${reason})` },
      ctx.now()
    );
    const locked = [byEmail, byIp].find((s) => !s.allowed);
    return locked
      ? { ok: false, error: `Too many sign-in attempts. Try again in ${Math.ceil(locked.retryAfterSec / 60)} minutes.`, retryAfterSec: locked.retryAfterSec }
      : { ok: false, error: BAD_LOGIN };
  };

  const staff = await ctx.db.findOne("staff", { email: address });
  if (!staff) {
    // spend the same time as a real check so response time does not reveal which emails have accounts
    await burnPasswordTime(input.password);
    return fail("unknown email");
  }
  if (!(await verifyPassword(input.password, staff.passwordHash))) return fail("wrong password", staff);
  if (staff.disabled) {
    await writeAudit(ctx.db, staffActor(staff, input.ip), { action: "auth.login.blocked", entity: "staff", entityId: staff.id, summary: "Correct password on a disabled account" }, ctx.now());
    return { ok: false, error: "This account has been disabled. Ask an owner to restore it." };
  }

  await Promise.all([clearLimit(ctx, emailKey)]);
  const patch: Partial<StaffRecord> = { lastLoginAt: ctx.now().toISOString() };
  if (needsRehash(staff.passwordHash)) patch.passwordHash = await hashPassword(input.password);
  const updated = await ctx.db.update("staff", staff.id, patch);
  const { token, session } = await createSession(ctx, { kind: "staff", subjectId: staff.id, ip: input.ip, userAgent: input.userAgent });
  await writeAudit(ctx.db, staffActor(updated, input.ip), { action: "auth.login", entity: "staff", entityId: staff.id, summary: "Signed in to the admin panel" }, ctx.now());
  return { ok: true, token, sessionId: session.id, staff: toStaffUser(updated) };
}

export const logoutAudit = (ctx: Ctx, staff: StaffUser, ipAddress?: string | null) =>
  writeAudit(ctx.db, staffActor(staff, ipAddress), { action: "auth.logout", entity: "staff", entityId: staff.id, summary: "Signed out" }, ctx.now());

/* ------------------------------------------------------------------------------------------------ passwords */

export type Result<T = unknown> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

export async function changeStaffPassword(ctx: Ctx, staff: StaffUser, input: { current: string; next: string; keepSessionId?: string; ip?: string | null }): Promise<Result> {
  const record = await ctx.db.get("staff", staff.id);
  if (!record || record.disabled) return { ok: false, error: "Please sign in again." };
  const key = `login:staff:email:${record.email}`;
  const locked = await isLocked(ctx, key);
  if (!locked.allowed) return { ok: false, error: "Too many attempts. Try again later." };
  if (!(await verifyPassword(input.current, record.passwordHash))) {
    await recordFailure(ctx, key, LIMITS.loginByEmail);
    return { ok: false, error: "Your current password is not correct.", field: "current" };
  }
  const problem = validatePassword(input.next, { min: MIN_STAFF_PASSWORD, email: record.email, name: record.name });
  if (problem) return { ok: false, error: problem, field: "next" };
  if (await verifyPassword(input.next, record.passwordHash)) return { ok: false, error: "Choose a password you have not used for this account.", field: "next" };
  const passwordHash = await hashPassword(input.next);
  const now = ctx.now().toISOString();
  await ctx.db.update("staff", record.id, { passwordHash, passwordChangedAt: now, mustChangePassword: false, updatedAt: now });
  // a new password signs every other device out
  const revoked = await revokeAllSessions(ctx, "staff", record.id, input.keepSessionId);
  await writeAudit(ctx.db, staffActor(record, input.ip), { action: "auth.password.change", entity: "staff", entityId: record.id, summary: `Changed password (${revoked} other session${revoked === 1 ? "" : "s"} signed out)` }, ctx.now());
  return { ok: true };
}

function resetMail(staff: StaffRecord, url: string, kind: "reset" | "invite") {
  const first = staff.name.split(" ")[0];
  return kind === "reset"
    ? {
        kind: "staff-password-reset",
        subject: "Reset your BADDIE admin password",
        text: `Hi ${first},\n\nSomeone asked to reset the password for your BADDIE admin account. Choose a new one here within 1 hour:\n\n${url}\n\nIf this was not you, ignore this email. Nothing changes until the link is used.\n`,
      }
    : {
        kind: "staff-invite",
        subject: "You have been invited to the BADDIE admin panel",
        text: `Hi ${first},\n\nYou now have a ${staff.role} account on the BADDIE admin panel. Choose your password here within 72 hours:\n\n${url}\n\nIf you were not expecting this, ignore this email.\n`,
      };
}

/** Always answers the same way, so the form cannot be used to find out which emails have accounts. */
export async function requestStaffPasswordReset(ctx: Ctx, input: { email: string; ip?: string | null }): Promise<void> {
  const address = lowerEmail(input.email);
  const ipRule = addressKey("reset:staff:ip", input.ip);
  const [byIp, byEmail] = await Promise.all([
    ipRule ? consume(ctx, ipRule, LIMITS.resetByIp) : { allowed: true, retryAfterSec: 0 },
    consume(ctx, `reset:staff:email:${address}`, LIMITS.resetByEmail),
  ]);
  if (!byIp.allowed || !byEmail.allowed) return;
  const staff = await ctx.db.findOne("staff", { email: address });
  if (!staff || staff.disabled) return;
  const token = await issueToken(ctx, { purpose: "password-reset", subjectKind: "staff", subjectId: staff.id, ttlMs: RESET_TTL_MS });
  const mail = resetMail(staff, `${ctx.siteUrl}/admin/reset-password?token=${token}`, "reset");
  await ctx.mailer.send({ to: staff.email, ...mail });
  await writeAudit(ctx.db, staffActor(staff, input.ip), { action: "auth.password.reset-requested", entity: "staff", entityId: staff.id, summary: "Requested a password reset link" }, ctx.now());
}

export async function isStaffResetTokenValid(ctx: Ctx, token: string | null | undefined): Promise<boolean> {
  return !!(await peekToken(ctx, "password-reset", "staff", token));
}

export async function resetStaffPasswordWithToken(ctx: Ctx, input: { token: string; password: string; ip?: string | null }): Promise<Result> {
  const row = await peekToken(ctx, "password-reset", "staff", input.token);
  if (!row) return { ok: false, error: "This link has expired or has already been used. Request a new one." };
  const staff = await ctx.db.get("staff", row.subjectId);
  if (!staff || staff.disabled) return { ok: false, error: "This link has expired or has already been used. Request a new one." };
  const problem = validatePassword(input.password, { min: MIN_STAFF_PASSWORD, email: staff.email, name: staff.name });
  if (problem) return { ok: false, error: problem, field: "password" };
  const passwordHash = await hashPassword(input.password);
  const now = ctx.now();
  const used = await ctx.db.transaction(async (tx) => {
    // consuming the token and changing the password happen together, so a link can never be used twice
    if (!(await consumeToken(tx, now, "password-reset", "staff", input.token))) return false;
    await tx.update("staff", staff.id, { passwordHash, passwordChangedAt: now.toISOString(), mustChangePassword: false, updatedAt: now.toISOString() });
    return true;
  });
  if (!used) return { ok: false, error: "This link has expired or has already been used. Request a new one." };
  await revokeAllSessions(ctx, "staff", staff.id);
  await clearLimit(ctx, `login:staff:email:${staff.email}`);
  await writeAudit(ctx.db, staffActor(staff, input.ip), { action: "auth.password.reset", entity: "staff", entityId: staff.id, summary: "Chose a new password from an emailed link" }, ctx.now());
  return { ok: true };
}

/* ------------------------------------------------------------------------------------------------ owner tools */

const roleSchema = z.enum(["owner", "manager", "support"]);

/** A password nobody knows: the account exists but can only be entered through an invite or reset link. */
const unusablePassword = () => hashPassword(randomToken(24));

export async function createOwner(ctx: Ctx, input: { email: string; name: string; password: string; mustChangePassword?: boolean }): Promise<Result<{ staff: StaffUser }>> {
  const parsed = z.object({ email, name }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const problem = validatePassword(input.password, { min: MIN_STAFF_PASSWORD, email: parsed.data.email, name: parsed.data.name });
  if (problem) return { ok: false, error: problem, field: "password" };
  const now = ctx.now().toISOString();
  const record: StaffRecord = {
    id: newId("stf"),
    email: parsed.data.email,
    name: parsed.data.name,
    role: "owner",
    passwordHash: await hashPassword(input.password),
    passwordChangedAt: now,
    mustChangePassword: input.mustChangePassword ?? false,
    disabled: false,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: null,
  };
  try {
    await ctx.db.insert("staff", record);
  } catch (error) {
    if ((error as Error).name === "UniqueViolation") return { ok: false, error: "There is already an account with that email." };
    throw error;
  }
  await writeAudit(ctx.db, { kind: "system", id: null, label: "System" }, { action: "staff.create", entity: "staff", entityId: record.id, summary: `Created owner account for ${record.email}` }, ctx.now());
  return { ok: true, staff: toStaffUser(record) };
}

/**
 * First-run convenience for deployments: with ADMIN_EMAIL and ADMIN_PASSWORD set and no staff yet, the first owner is
 * created at startup. There is deliberately no public "set up the admin" page: anything reachable from the internet
 * could be used by a stranger to claim the shop first.
 */
export async function bootstrapOwnerFromEnv(ctx: Ctx): Promise<void> {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  if ((await ctx.db.count("staff")) > 0) return;
  const result = await createOwner(ctx, { email: ADMIN_EMAIL, name: ADMIN_NAME || "Owner", password: ADMIN_PASSWORD });
  if (!result.ok) console.error(`[baddie] ADMIN_EMAIL/ADMIN_PASSWORD were ignored: ${result.error}`);
  else console.info(`[baddie] Created the first owner account for ${ADMIN_EMAIL}. You can remove ADMIN_PASSWORD from the environment now.`);
}

/**
 * Sets a staff password directly. Only the command line uses it (`npm run admin:reset`): whoever can run that already
 * controls the server and its database, which is the recovery path when the only owner is locked out and email is not
 * connected yet. Signs the person out everywhere and lifts any sign-in lockout.
 */
export async function setStaffPasswordByEmail(ctx: Ctx, input: { email: string; password: string }): Promise<Result<{ staff: StaffUser }>> {
  const address = lowerEmail(input.email);
  const staff = await ctx.db.findOne("staff", { email: address });
  if (!staff) return { ok: false, error: `There is no staff account for ${address}.` };
  const problem = validatePassword(input.password, { min: MIN_STAFF_PASSWORD, email: staff.email, name: staff.name });
  if (problem) return { ok: false, error: problem, field: "password" };
  const now = ctx.now().toISOString();
  const updated = await ctx.db.update("staff", staff.id, { passwordHash: await hashPassword(input.password), passwordChangedAt: now, mustChangePassword: false, disabled: false, updatedAt: now });
  await revokeAllSessions(ctx, "staff", staff.id);
  await clearLimit(ctx, `login:staff:email:${address}`);
  await writeAudit(ctx.db, { kind: "system", id: null, label: "Command line" }, { action: "staff.password.cli", entity: "staff", entityId: staff.id, summary: `Password for ${staff.email} was set from the command line` }, ctx.now());
  return { ok: true, staff: toStaffUser(updated) };
}

export async function listStaff(ctx: Ctx): Promise<StaffUser[]> {
  return (await ctx.db.find("staff", { sort: { by: "createdAt" } })).map(toStaffUser);
}

export async function getStaff(ctx: Ctx, id: string): Promise<StaffUser | null> {
  const r = await ctx.db.get("staff", id);
  return r ? toStaffUser(r) : null;
}

async function activeOwnerCount(ctx: Ctx) {
  return ctx.db.count("staff", { role: "owner", disabled: false });
}

/** Creates the account with a password nobody knows and returns the one-time link its owner uses to choose one. */
export async function inviteStaff(ctx: Ctx, actor: Actor, input: { name: string; email: string; role: StaffRole }): Promise<Result<{ staff: StaffUser; inviteUrl: string }>> {
  const parsed = z.object({ email, name, role: roleSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const now = ctx.now().toISOString();
  const record: StaffRecord = {
    id: newId("stf"),
    email: parsed.data.email,
    name: parsed.data.name,
    role: parsed.data.role,
    passwordHash: await unusablePassword(),
    passwordChangedAt: now,
    mustChangePassword: true,
    disabled: false,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: actor.id,
  };
  try {
    await ctx.db.insert("staff", record);
  } catch (error) {
    if ((error as Error).name === "UniqueViolation") return { ok: false, error: "There is already an account with that email.", field: "email" };
    throw error;
  }
  const token = await issueToken(ctx, { purpose: "password-reset", subjectKind: "staff", subjectId: record.id, ttlMs: INVITE_TTL_MS });
  const inviteUrl = `${ctx.siteUrl}/admin/reset-password?token=${token}`;
  await ctx.mailer.send({ to: record.email, ...resetMail(record, inviteUrl, "invite") });
  await writeAudit(ctx.db, actor, { action: "staff.invite", entity: "staff", entityId: record.id, summary: `Invited ${record.email} as ${record.role}` }, ctx.now());
  return { ok: true, staff: toStaffUser(record), inviteUrl };
}

export async function updateStaff(ctx: Ctx, actor: Actor, id: string, patch: { name?: string; role?: StaffRole; disabled?: boolean }): Promise<Result<{ staff: StaffUser }>> {
  const target = await ctx.db.get("staff", id);
  if (!target) return { ok: false, error: "That account no longer exists." };
  const changes: Partial<StaffRecord> = {};
  if (patch.name !== undefined) {
    const n = name.safeParse(patch.name);
    if (!n.success) return { ok: false, error: n.error.issues[0].message, field: "name" };
    changes.name = n.data;
  }
  if (patch.role !== undefined && patch.role !== target.role) {
    if (!roleSchema.safeParse(patch.role).success) return { ok: false, error: "Choose a role.", field: "role" };
    if (id === actor.id) return { ok: false, error: "You cannot change your own role. Ask another owner." };
    changes.role = patch.role;
  }
  if (patch.disabled !== undefined && patch.disabled !== target.disabled) {
    if (id === actor.id) return { ok: false, error: "You cannot disable your own account. Ask another owner." };
    changes.disabled = patch.disabled;
  }
  const losesOwner = target.role === "owner" && !target.disabled && (changes.role && changes.role !== "owner" || changes.disabled === true);
  if (losesOwner && (await activeOwnerCount(ctx)) <= 1) return { ok: false, error: "There must always be at least one active owner." };
  if (!Object.keys(changes).length) return { ok: true, staff: toStaffUser(target) };
  const updated = await ctx.db.update("staff", id, { ...changes, updatedAt: ctx.now().toISOString() });
  // a changed role or a disabled account must not keep working on an old session
  if (changes.disabled || changes.role) await revokeAllSessions(ctx, "staff", id);
  await writeAudit(ctx.db, actor, { action: "staff.update", entity: "staff", entityId: id, summary: `Updated ${target.email}: ${Object.entries(changes).map(([k, v]) => `${k} → ${String(v)}`).join(", ")}` }, ctx.now());
  return { ok: true, staff: toStaffUser(updated) };
}

/** For a lost or possibly stolen password: signs the person out everywhere and issues a fresh link. */
export async function resetStaffAccess(ctx: Ctx, actor: Actor, id: string): Promise<Result<{ inviteUrl: string }>> {
  const target = await ctx.db.get("staff", id);
  if (!target) return { ok: false, error: "That account no longer exists." };
  if (id === actor.id) return { ok: false, error: "Change your own password from My account." };
  const now = ctx.now().toISOString();
  await ctx.db.update("staff", id, { passwordHash: await unusablePassword(), passwordChangedAt: now, mustChangePassword: true, updatedAt: now });
  await revokeAllSessions(ctx, "staff", id);
  const token = await issueToken(ctx, { purpose: "password-reset", subjectKind: "staff", subjectId: id, ttlMs: INVITE_TTL_MS });
  const inviteUrl = `${ctx.siteUrl}/admin/reset-password?token=${token}`;
  await ctx.mailer.send({ to: target.email, ...resetMail(target, inviteUrl, "invite") });
  await writeAudit(ctx.db, actor, { action: "staff.reset-access", entity: "staff", entityId: id, summary: `Reset access for ${target.email} and signed them out everywhere` }, ctx.now());
  return { ok: true, inviteUrl };
}

export async function renameSelf(ctx: Ctx, staff: StaffUser, newName: string): Promise<Result<{ staff: StaffUser }>> {
  const n = name.safeParse(newName);
  if (!n.success) return { ok: false, error: n.error.issues[0].message, field: "name" };
  if (n.data === staff.name) return { ok: true, staff };
  const updated = await ctx.db.update("staff", staff.id, { name: n.data, updatedAt: ctx.now().toISOString() });
  await writeAudit(ctx.db, staffActor(staff), { action: "staff.rename", entity: "staff", entityId: staff.id, summary: `${staff.email} changed their name from ${staff.name} to ${n.data}` }, ctx.now());
  return { ok: true, staff: toStaffUser(updated) };
}
