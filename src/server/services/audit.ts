import "server-only";
import type { Reader, Writer } from "../db/types";
import type { AuditActorKind, StaffRole } from "../db/schema";
import { newId } from "../auth/tokens";

/** Who is doing something. Passed to every service function that changes data, and written to the audit log. */
export interface Actor {
  kind: AuditActorKind;
  id: string | null;
  /** "Ana Khan <ana@baddie.pk>" as it should read in the log */
  label: string;
  role?: StaffRole;
  ip?: string | null;
}

export const SYSTEM_ACTOR: Actor = { kind: "system", id: null, label: "System" };

export interface AuditEntry {
  /** dotted verb: `product.update`, `order.status`, `auth.login.failed` */
  action: string;
  entity?: string;
  entityId?: string;
  summary: string;
  meta?: Record<string, unknown>;
}

/** Appends to the audit log. Pass a transaction to make the entry commit together with the change it describes. */
export async function writeAudit(w: Writer, actor: Actor, entry: AuditEntry, now: Date): Promise<void> {
  await w.insert("audit", {
    id: newId("aud"),
    at: now.toISOString(),
    actorKind: actor.kind,
    actorId: actor.id,
    actorLabel: actor.label,
    action: entry.action,
    entity: entry.entity ?? null,
    entityId: entry.entityId ?? null,
    summary: entry.summary.slice(0, 300),
    meta: entry.meta ?? null,
    ip: actor.ip ?? null,
  });
}

export interface AuditFilter {
  entity?: string;
  entityId?: string;
  actorId?: string;
  /** one prefix (`order.`) or several (`faq.`, `page.`) */
  actionPrefix?: string | string[];
  /** words that must appear in the summary or the action (case-insensitive) */
  q?: string;
  limit?: number;
  offset?: number;
}

export async function listAudit(db: Reader, f: AuditFilter = {}) {
  const rows = await db.find("audit", {
    where: { ...(f.entity ? { entity: f.entity } : {}), ...(f.entityId ? { entityId: f.entityId } : {}), ...(f.actorId ? { actorId: f.actorId } : {}) },
    sort: { by: "at", dir: "desc" },
  });
  const q = f.q?.trim().toLowerCase();
  const prefixes = f.actionPrefix === undefined ? [] : Array.isArray(f.actionPrefix) ? f.actionPrefix : [f.actionPrefix];
  const filtered = rows.filter((r) => (!prefixes.length || prefixes.some((p) => r.action.startsWith(p))) && (!q || `${r.action} ${r.summary} ${r.actorLabel}`.toLowerCase().includes(q)));
  const start = f.offset ?? 0;
  return { rows: filtered.slice(start, start + (f.limit ?? 50)), total: filtered.length };
}
