import "server-only";
import type { Ctx } from "../context";
import type { SessionKind, TokenPurpose, TokenRecord } from "../db/schema";
import type { Writer } from "../db/types";
import { newId, randomToken, sha256Hex } from "./tokens";

/**
 * One-time links sent by email: password reset and email verification. The emailed token is random and single use, the
 * database keeps only its hash, and issuing a new one cancels the older ones for the same person and purpose.
 */
export async function issueToken(ctx: Ctx, input: { purpose: TokenPurpose; subjectKind: SessionKind; subjectId: string; ttlMs: number }): Promise<string> {
  const token = randomToken();
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const older = await tx.find("tokens", { where: { purpose: input.purpose, subjectKind: input.subjectKind, subjectId: input.subjectId, usedAt: null } });
    for (const t of older) await tx.update("tokens", t.id, { usedAt: now.toISOString() });
    await tx.insert("tokens", {
      id: newId("tok"),
      purpose: input.purpose,
      subjectKind: input.subjectKind,
      subjectId: input.subjectId,
      tokenHash: sha256Hex(token),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + input.ttlMs).toISOString(),
      usedAt: null,
    });
  });
  return token;
}

/** Looks a token up without using it (to decide whether to show the "choose a new password" form). */
export async function peekToken(ctx: Ctx, purpose: TokenPurpose, subjectKind: SessionKind, token: string | null | undefined): Promise<TokenRecord | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const row = await ctx.db.findOne("tokens", { tokenHash: sha256Hex(token) });
  if (!row || row.purpose !== purpose || row.subjectKind !== subjectKind || row.usedAt || new Date(row.expiresAt) <= ctx.now()) return null;
  return row;
}

/** Uses a token. Call inside the transaction that makes the change it authorises, so the two succeed or fail together. */
export async function consumeToken(tx: Writer, now: Date, purpose: TokenPurpose, subjectKind: SessionKind, token: string): Promise<TokenRecord | null> {
  const row = await tx.findOne("tokens", { tokenHash: sha256Hex(token) });
  if (!row || row.purpose !== purpose || row.subjectKind !== subjectKind || row.usedAt || new Date(row.expiresAt) <= now) return null;
  return tx.update("tokens", row.id, { usedAt: now.toISOString() });
}
