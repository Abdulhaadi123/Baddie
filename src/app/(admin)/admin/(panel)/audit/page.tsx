import type { Metadata } from "next";
import { Badge, Card, Empty, Pager, PageHead, one, pageNumber, withParams, type SearchParams, type Tone } from "@/components/admin/ui";
import { FormFilters } from "@/components/admin/FormFilters";
import { formatDateTimeLong } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { listAudit } from "@/server/services/audit";
import { listStaff } from "@/server/services/staff";

export const metadata: Metadata = { title: "Audit log" };
const PER_PAGE = 40;

/** The areas people think in, each a set of action prefixes (actions are written `thing.verb`). */
const AREAS: { id: string; label: string; prefixes: string[] }[] = [
  { id: "sign-in", label: "Sign-ins and passwords", prefixes: ["auth."] },
  { id: "orders", label: "Orders", prefixes: ["order."] },
  { id: "catalogue", label: "Products, stock, collections", prefixes: ["product.", "inventory.", "collection.", "category.", "media."] },
  { id: "coupons", label: "Coupons", prefixes: ["coupon."] },
  { id: "customers", label: "Customers", prefixes: ["customer."] },
  { id: "inbox", label: "Messages and newsletter", prefixes: ["message.", "subscriber."] },
  { id: "content", label: "Content", prefixes: ["testimonial.", "faq.", "page."] },
  { id: "settings", label: "Settings", prefixes: ["settings."] },
  { id: "team", label: "Team", prefixes: ["staff."] },
];

const tone = (action: string): Tone => (/failed|blocked|delete|cancel/.test(action) ? "bad" : /create|invite|register|place/.test(action) ? "ok" : /login|logout/.test(action) ? "info" : "neutral");

export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("audit:view");
  const sp = await searchParams;
  const area = AREAS.find((a) => a.id === one(sp.area));
  const who = one(sp.who);
  const q = one(sp.q).slice(0, 80);
  const page = pageNumber(sp.page);
  const [team, result] = await Promise.all([
    listStaff(ctx),
    listAudit(ctx.db, { actionPrefix: area?.prefixes, actorId: who && who !== "system" ? who : undefined, q, limit: 5000 }),
  ]);
  const rows = (who === "system" ? result.rows.filter((r) => r.actorKind === "system") : result.rows).filter((r) => who !== "customers" || r.actorKind === "customer");
  const total = rows.length;
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (n: number) => withParams("/admin/audit", { area: area?.id, who, q, page: n });

  return (
    <>
      <PageHead title="Audit log" sub="Every change made in the shop and every sign-in attempt, newest first. Entries cannot be edited or removed from here." />
      <Card flush>
        <FormFilters action="/admin/audit">
          <input type="search" name="q" defaultValue={q} placeholder="Search the log" aria-label="Search the log" className="adm-input" />
          <select name="area" defaultValue={area?.id ?? ""} aria-label="Area" className="adm-select">
            <option value="">All areas</option>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
          <select name="who" defaultValue={who} aria-label="Who" className="adm-select">
            <option value="">Everyone</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
            <option value="system">The system and shoppers</option>
          </select>
        </FormFilters>
        {shown.length === 0 ? (
          <Empty title="Nothing matches">Try a different search or area.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">What</th>
                  <th scope="col">From</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTimeLong(r.at)}</td>
                    <td>{r.actorLabel}</td>
                    <td>
                      <Badge tone={tone(r.action)}>{r.action}</Badge>
                      <div style={{ marginTop: "0.25rem" }}>{r.summary}</div>
                    </td>
                    <td className="muted mono">{r.ip ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} perPage={PER_PAGE} total={total} href={href} />
      </Card>
    </>
  );
}
