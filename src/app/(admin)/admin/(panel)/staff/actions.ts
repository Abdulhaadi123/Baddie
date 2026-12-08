"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import type { StaffRole } from "@/server/db/schema";
import { ROLES } from "@/server/auth/rbac";
import { inviteStaff, resetStaffAccess, updateStaff } from "@/server/services/staff";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, outcome, parse, readForm, text } from "@/server/web/form";

const id = z.string().min(1).max(60);
const role = z.enum(ROLES.map((r) => r.id) as [StaffRole, ...StaffRole[]], { error: "Choose a role." });

/** Creates the account and answers with the one-time link, which the screen shows once (it is also emailed when email sending is connected). */
export const inviteStaffAction = adminAction("staff:manage", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ name: text("their name", { min: 2, max: 80 }), email: text("their email", { min: 3, max: 200 }), role }), form);
  if (!p.ok) return p.state;
  const result = await inviteStaff(call.ctx, call.actor, p.data);
  if (!result.ok) return outcome(result, form, "");
  refresh();
  const sent = call.ctx.mailer.delivers;
  return done(sent ? `Invitation sent to ${result.staff.email}.` : `Account created for ${result.staff.email}. Email sending is not connected, so send them the link below yourself.`, { data: { inviteUrl: result.inviteUrl, email: result.staff.email, emailed: sent ? "yes" : "no" } });
});

export const saveStaffAction = adminAction("staff:manage", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, name: text("their name", { min: 2, max: 80 }), role }), form);
  if (!p.ok) return p.state;
  const result = await updateStaff(call.ctx, call.actor, p.data.id, { name: p.data.name, role: p.data.role });
  if (result.ok) refresh();
  return outcome(result, form, "Saved.");
});

export const disableStaffAction = adminAction("staff:manage", async (call, formData) => {
  const p = parse(z.object({ id, disabled: flag }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await updateStaff(call.ctx, call.actor, p.data.id, { disabled: p.data.disabled });
  refresh();
  return result.ok ? done(p.data.disabled ? "Account switched off and signed out everywhere." : "Account switched on.") : fail(result.error);
});

export const resetStaffAccessAction = adminAction("staff:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await resetStaffAccess(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  refresh();
  return done("They are signed out everywhere and have a new link.", { data: { inviteUrl: result.inviteUrl, emailed: call.ctx.mailer.delivers ? "yes" : "no" } });
});
