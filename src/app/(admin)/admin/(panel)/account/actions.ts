"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { revokeAllSessions, revokeSession } from "@/server/auth/session";
import { writeAudit } from "@/server/services/audit";
import { renameSelf } from "@/server/services/staff";
import { adminAction } from "@/server/web/action";
import { done, fail, outcome, parse, readForm, text } from "@/server/web/form";

/** Everything here changes the signed-in person's own account, so no permission beyond being signed in is needed. */

export const renameAction = adminAction(null, async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ name: text("your name", { min: 2, max: 80 }) }), form);
  if (!p.ok) return p.state;
  const result = await renameSelf(call.ctx, call.staff, p.data.name);
  if (result.ok) refresh();
  return outcome(result, form, "Saved.");
});

export const signOutOthersAction = adminAction(null, async (call) => {
  const ended = await revokeAllSessions(call.ctx, "staff", call.staff.id, call.sessionId);
  await writeAudit(call.ctx.db, call.actor, { action: "staff.sessions-ended", entity: "staff", entityId: call.staff.id, summary: `${call.staff.email} signed out ${ended} other ${ended === 1 ? "device" : "devices"}` }, call.ctx.now());
  refresh();
  return done(ended === 0 ? "You were not signed in anywhere else." : `Signed out of ${ended} other ${ended === 1 ? "device" : "devices"}.`);
});

export const endSessionAction = adminAction(null, async (call, formData) => {
  const p = parse(z.object({ id: z.string().min(1).max(60) }), readForm(formData));
  if (!p.ok) return p.state;
  if (p.data.id === call.sessionId) return fail("That is this device. Use “Sign out” in the menu instead.");
  const session = await call.ctx.db.get("sessions", p.data.id);
  // a session id from someone else's account is treated like one that does not exist
  if (!session || session.kind !== "staff" || session.subjectId !== call.staff.id) return fail("That session has already ended.");
  await revokeSession(call.ctx, session.id);
  refresh();
  return done("Signed out.");
});
