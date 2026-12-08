"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { sendCustomerResetLink, sendCustomerVerification, setCustomerDisabled, signOutCustomerEverywhere } from "@/server/services/admin/customers";
import { adminAction } from "@/server/web/action";
import { done, fail, flag, parse, readForm } from "@/server/web/form";

const id = z.string().min(1).max(60);

export const disableCustomerAction = adminAction("customers:manage", async (call, formData) => {
  const p = parse(z.object({ id, disabled: flag }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await setCustomerDisabled(call.ctx, call.actor, p.data.id, p.data.disabled);
  refresh();
  return result.ok ? done(p.data.disabled ? "Account switched off and signed out." : "Account switched on.") : fail(result.error);
});

export const signOutCustomerAction = adminAction("customers:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await signOutCustomerEverywhere(call.ctx, call.actor, p.data.id);
  refresh();
  return result.ok ? done(result.ended === 0 ? "They were not signed in anywhere." : `Signed out of ${result.ended} ${result.ended === 1 ? "device" : "devices"}.`) : fail(result.error);
});

export const customerResetLinkAction = adminAction("customers:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await sendCustomerResetLink(call.ctx, call.actor, p.data.id);
  return result.ok ? done(call.ctx.mailer.delivers ? "Reset email sent." : "Reset email saved in the Email outbox. Email sending is not connected, so it was not delivered: copy the link from there.") : fail(result.error);
});

export const customerVerifyLinkAction = adminAction("customers:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await sendCustomerVerification(call.ctx, call.actor, p.data.id);
  return result.ok ? done(call.ctx.mailer.delivers ? "Verification email sent." : "Verification email saved in the Email outbox. Email sending is not connected, so it was not delivered: copy the link from there.") : fail(result.error);
});
