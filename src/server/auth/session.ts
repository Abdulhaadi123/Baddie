import "server-only";
import type { Ctx } from "../context";
import type { SessionKind, SessionRecord } from "../db/schema";
import { newId, randomToken, sha256Hex } from "./tokens";

/**
 * SESSIONS. A session is a random 256-bit token kept in an HttpOnly cookie; the database stores only its SHA-256 hash.
 * Staff sessions end after 8 hours without activity or 7 days in total; shopper sessions after 30 days idle or 90 total.
 * Nothing about the user is stored in the cookie, so changing a role, disabling an account or changing a password takes
 * effect on the very next request.
 */
export const SESSION_POLICY: Record<SessionKind, { idleMs: number; absoluteMs: number; max: number }> = {
  staff: { idleMs: 8 * 3_600_000, absoluteMs: 7 * 86_400_000, max: 10 },
  customer: { idleMs: 30 * 86_400_000, absoluteMs: 90 * 86_400_000, max: 20 },
};

/** How often the "last seen" time is written, so a busy page does not write on every request. */
const TOUCH_EVERY_MS = 5 * 60_000;

export interface CreatedSession {
  token: string;
  session: SessionRecord;
}

export async function createSession(ctx: Ctx, input: { kind: SessionKind; subjectId: string; ip?: string | null; userAgent?: string | null }): Promise<CreatedSession> {
  const policy = SESSION_POLICY[input.kind];
  const now = ctx.now();
  const token = randomToken();
  const session: SessionRecord = {
    id: newId("ses"),
    kind: input.kind,
    subjectId: input.subjectId,
    tokenHash: sha256Hex(token),
    createdAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
    idleExpiresAt: new Date(now.getTime() + policy.idleMs).toISOString(),
    expiresAt: new Date(now.getTime() + policy.absoluteMs).toISOString(),
    ip: input.ip ?? null,
    userAgent: input.userAgent ? input.userAgent.slice(0, 200) : null,
  };
  await ctx.db.transaction(async (tx) => {
    await tx.insert("sessions", session);
    // keep the newest few sessions per person; the oldest are signed out
    const mine = await tx.find("sessions", { where: { kind: input.kind, subjectId: input.subjectId }, sort: { by: "createdAt", dir: "desc" } });
    for (const old of mine.slice(policy.max)) await tx.delete("sessions", old.id);
  });
  return { token, session };
}

/** Looks a cookie value up. Returns null for unknown, expired or idle sessions (and removes the expired ones). */
export async function resolveSession(ctx: Ctx, kind: SessionKind, token: string | undefined | null): Promise<SessionRecord | null> {
  if (!token || token.length < 32 || token.length > 200) return null;
  const session = await ctx.db.findOne("sessions", { tokenHash: sha256Hex(token) });
  if (!session || session.kind !== kind) return null;
  const now = ctx.now();
  if (new Date(session.expiresAt) <= now || new Date(session.idleExpiresAt) <= now) {
    await ctx.db.delete("sessions", session.id);
    return null;
  }
  if (now.getTime() - new Date(session.lastSeenAt).getTime() > TOUCH_EVERY_MS) {
    const idleExpiresAt = new Date(Math.min(now.getTime() + SESSION_POLICY[kind].idleMs, new Date(session.expiresAt).getTime())).toISOString();
    return ctx.db.update("sessions", session.id, { lastSeenAt: now.toISOString(), idleExpiresAt }).catch(() => session);
  }
  return session;
}

export const revokeSession = (ctx: Ctx, id: string) => ctx.db.delete("sessions", id);

export async function revokeSessionByToken(ctx: Ctx, token: string | undefined | null): Promise<void> {
  if (!token) return;
  await ctx.db.deleteWhere("sessions", { tokenHash: sha256Hex(token) });
}

/** Signs a person out everywhere, optionally keeping one session (the one making the request). */
export async function revokeAllSessions(ctx: Ctx, kind: SessionKind, subjectId: string, exceptSessionId?: string): Promise<number> {
  const rows = await ctx.db.find("sessions", { where: { kind, subjectId } });
  const victims = rows.filter((s) => s.id !== exceptSessionId);
  await Promise.all(victims.map((s) => ctx.db.delete("sessions", s.id)));
  return victims.length;
}

export async function listSessions(ctx: Ctx, kind: SessionKind, subjectId: string): Promise<SessionRecord[]> {
  const now = ctx.now().toISOString();
  const rows = await ctx.db.find("sessions", { where: { kind, subjectId }, sort: { by: "lastSeenAt", dir: "desc" } });
  return rows.filter((s) => s.expiresAt > now && s.idleExpiresAt > now);
}

/** Deletes sessions and one-time tokens that have expired. Safe to call often. */
export async function purgeExpired(ctx: Ctx): Promise<void> {
  const now = ctx.now().toISOString();
  const [sessions, tokens] = await Promise.all([
    ctx.db.find("sessions", { where: { expiresAt: { lt: now } } }),
    ctx.db.find("tokens", { where: { expiresAt: { lt: now } } }),
  ]);
  const idle = await ctx.db.find("sessions", { where: { idleExpiresAt: { lt: now } } });
  await Promise.all([
    ...[...sessions, ...idle].map((s) => ctx.db.delete("sessions", s.id)),
    ...tokens.map((t) => ctx.db.delete("tokens", t.id)),
  ]);
}
