import { authorizeStaffRequest } from "@/server/auth/dal";
import { writeAudit } from "@/server/services/audit";
import { subscribersCsv } from "@/server/services/admin/inbox";
import { storeDay } from "@/lib/format";

/** GET /admin/newsletter/export: the current subscribers as a CSV file. Staff with the newsletter permission only; never cached. */
export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await authorizeStaffRequest(request, "newsletter:manage");
  if (!auth.ok) return new Response(auth.error, { status: auth.status, headers: { "Cache-Control": "no-store" } });
  const csv = await subscribersCsv(auth.ctx.db);
  await writeAudit(auth.ctx.db, auth.actor, { action: "subscriber.export", entity: "subscriber", summary: "Downloaded the newsletter list" }, auth.ctx.now());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="baddie-newsletter-${storeDay(auth.ctx.now())}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
