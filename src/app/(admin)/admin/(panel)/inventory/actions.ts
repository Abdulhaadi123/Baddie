"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { STOCK_REASONS } from "@/lib/product-meta";
import { adjustStock } from "@/server/services/admin/catalog";
import { adminAction } from "@/server/web/action";
import { outcome, parse, readForm, text, whole } from "@/server/web/form";

const id = z.string().min(1).max(60);

/** "Add", "Remove" or "Set the count to": the form says what the person means, the service gets a signed amount. */
export const adjustStockAction = adminAction("inventory:adjust", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(
    z.object({
      productId: id,
      variantId: z.string().max(40).default(""),
      mode: z.enum(["add", "remove", "set"], { error: "Choose what you are doing." }),
      amount: whole("the number", { min: 0, max: 100_000 }),
      reason: z.enum(STOCK_REASONS.map((r) => r.id) as [string, ...string[]], { error: "Choose a reason." }),
      note: text("a note", { max: 200 }),
    }),
    form
  );
  if (!p.ok) return p.state;
  const { mode, amount } = p.data;
  const result = await adjustStock(call.ctx, call.actor, {
    productId: p.data.productId,
    variantId: p.data.variantId || null,
    mode: mode === "set" ? "set" : "add",
    amount: mode === "remove" ? -amount : amount,
    reason: p.data.reason as never,
    note: p.data.note,
  });
  refresh();
  if (!result.ok) return outcome(result, form, "");
  return { ok: true, message: `Now ${result.after} in stock (was ${result.before}).` };
});
