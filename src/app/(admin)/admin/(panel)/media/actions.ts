"use server";

import { refresh } from "next/cache";
import * as z from "zod";
import { deleteMedia } from "@/server/services/admin/media";
import { adminAction } from "@/server/web/action";
import { done, fail, parse, readForm } from "@/server/web/form";

export const deleteMediaAction = adminAction("products:write", async (call, formData) => {
  const p = parse(z.object({ id: z.string().min(1).max(60) }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteMedia(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  refresh();
  return done("Deleted.");
});
