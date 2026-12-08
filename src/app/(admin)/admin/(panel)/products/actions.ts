"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { PRODUCT_STATUSES, deleteProduct, saveProduct, setProductStatus } from "@/server/services/admin/catalog";
import { adminAction } from "@/server/web/action";
import { done, fail, outcome, parse, readForm } from "@/server/web/form";
import { parseProductForm } from "@/server/web/product-form";

/** Every action re-checks the session and the permission (see adminAction) and answers with a message the screen shows. */

const id = z.string().min(1).max(60);
const ids = <T extends readonly { id: string }[]>(list: T) => list.map((x) => x.id) as [string, ...string[]];

export const saveProductAction = adminAction("products:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parseProductForm(form);
  if (!p.ok) return p.state;
  const result = await saveProduct(call.ctx, call.actor, p.id, p.input);
  if (!result.ok) return outcome(result, form, "");
  if (!p.id) redirect(`/admin/products/${result.product.id}?notice=created`);
  refresh();
  return done("Saved. The shop shows the change straight away.");
});

export const productStatusAction = adminAction("products:write", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id, status: z.enum(ids(PRODUCT_STATUSES), { error: "Choose a status." }) }), form);
  if (!p.ok) return p.state;
  const result = await setProductStatus(call.ctx, call.actor, p.data.id, p.data.status as never);
  refresh();
  return result.ok ? done("Updated.") : fail(result.error);
});

export const deleteProductAction = adminAction("products:delete", async (call, formData) => {
  const form = readForm(formData);
  const p = parse(z.object({ id }), form);
  if (!p.ok) return p.state;
  const result = await deleteProduct(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  redirect("/admin/products?notice=deleted");
});
