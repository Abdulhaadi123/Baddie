"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/commerce/orders";
import { addInternalNote, cancelOrderByShop, resendOrderEmail, setOrderStatus, setPaymentStatus, setTracking } from "@/server/services/admin/orders";
import { adminAction } from "@/server/web/action";
import { flag, outcome, parse, readForm, text } from "@/server/web/form";

/** Every action re-checks the session and the permission (see adminAction) and answers with a message the screen shows. */

const id = z.string().min(1).max(60);

export const statusAction = adminAction("orders:update", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, status: z.enum(ORDER_STATUSES.map((s) => s.id) as [string, ...string[]], { error: "Choose a status." }), note: text("a note", { max: 300 }), notify: flag }), form);
  if (!p.ok) return p.state;
  const result = await setOrderStatus(call.ctx, call.actor, p.data.id, { status: p.data.status as never, note: p.data.note, notify: p.data.notify });
  refresh();
  return outcome(result, form, "Status updated.");
});

export const paymentAction = adminAction("orders:payment", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, status: z.enum(PAYMENT_STATUSES.map((s) => s.id) as [string, ...string[]], { error: "Choose a payment status." }), note: text("a note", { max: 200 }).default("") }), form);
  if (!p.ok) return p.state;
  const result = await setPaymentStatus(call.ctx, call.actor, p.data.id, p.data.status as never, p.data.note);
  refresh();
  return outcome(result, form, "Payment updated.");
});

export const trackingAction = adminAction("orders:update", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, courier: text("the courier", { max: 60 }), number: text("the tracking number", { max: 80 }), url: text("the tracking link", { max: 300 }) }), form);
  if (!p.ok) return p.state;
  const result = await setTracking(call.ctx, call.actor, p.data.id, p.data);
  refresh();
  return outcome(result, form, p.data.number ? "Tracking saved." : "Tracking removed.");
});

export const noteAction = adminAction("orders:update", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, note: text("a note", { min: 1, max: 1000 }) }), form);
  if (!p.ok) return p.state;
  const result = await addInternalNote(call.ctx, call.actor, p.data.id, p.data.note);
  refresh();
  return outcome(result.ok ? { ok: true } : { ok: false, error: result.error, field: result.field }, form, "Note added.");
});

export const cancelAction = adminAction("orders:cancel", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, reason: text("a reason", { max: 300 }), notify: flag }), form);
  if (!p.ok) return p.state;
  const result = await cancelOrderByShop(call.ctx, call.actor, p.data.id, { reason: p.data.reason, notify: p.data.notify });
  refresh();
  return outcome(result, form, "Order cancelled and the stock put back.");
});

export const resendAction = adminAction("orders:update", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id }), form);
  if (!p.ok) return p.state;
  const result = await resendOrderEmail(call.ctx, call.actor, p.data.id);
  return outcome(result, form, call.ctx.mailer.delivers ? "Confirmation email sent again." : "Confirmation email saved in the Email outbox. Email sending is not connected, so it was not delivered.");
});
