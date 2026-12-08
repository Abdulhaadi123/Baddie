import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams, type Tone } from "@/components/admin/ui";
import { describeCoupon } from "@/lib/commerce/coupons";
import { formatDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { toPublicCoupon } from "@/server/services/coupons";
import { couponState, listCoupons, type CouponState } from "@/server/services/admin/coupons";
import { couponActiveAction } from "./actions";

export const metadata: Metadata = { title: "Coupons" };
const NOTICES: Record<string, string> = { deleted: "The code was deleted." };
const STATE: Record<CouponState, { label: string; tone: Tone }> = {
  live: { label: "Live", tone: "ok" },
  scheduled: { label: "Starts later", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
  "used-up": { label: "Used up", tone: "warn" },
  off: { label: "Switched off", tone: "neutral" },
};

export default async function CouponsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("coupons:manage");
  const sp = await searchParams;
  const coupons = await listCoupons(ctx.db);
  const now = ctx.now();
  const notice = NOTICES[one(sp.notice)];

  return (
    <>
      <PageHead
        title="Coupons"
        sub="Discount codes customers type at checkout. Codes that have been used cannot be deleted, only switched off, so past orders keep their record."
        actions={
          <Link href="/admin/coupons/new" className="adm-btn" data-variant="primary">
            <Plus size={16} aria-hidden="true" /> New code
          </Link>
        }
      />
      {notice && <Notice tone="ok">{notice}</Notice>}
      <Card flush>
        {coupons.length === 0 ? (
          <Empty title="No codes yet">Create the first one with the button above.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Discount</th>
                  <th scope="col">When</th>
                  <th scope="col" className="num">Used</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => {
                  const state = couponState(c, now);
                  const d = describeCoupon(toPublicCoupon(c));
                  return (
                    <tr key={c.id}>
                      <td className="nw">
                        <Link href={`/admin/coupons/${c.id}`} className="cell-main" style={{ fontFamily: "ui-monospace, monospace", letterSpacing: "0.02em" }}>
                          {c.code}
                        </Link>
                        {c.featured && <div><Badge tone="info">On the home page</Badge></div>}
                      </td>
                      <td>
                        {d.title}
                        <div className="muted" style={{ fontSize: "0.78rem" }}>{d.text}</div>
                      </td>
                      <td className="muted" style={{ whiteSpace: "nowrap" }}>
                        {c.startsAt || c.endsAt ? (
                          <>
                            {c.startsAt ? formatDate(c.startsAt) : "Now"} → {c.endsAt ? formatDate(c.endsAt) : "no end"}
                          </>
                        ) : (
                          "Always"
                        )}
                      </td>
                      <td className="num">
                        {c.usedCount}
                        {c.usageLimit !== null && <span className="muted"> / {c.usageLimit}</span>}
                      </td>
                      <td>
                        <Badge tone={STATE[state].tone}>{STATE[state].label}</Badge>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <ActionButton action={couponActiveAction} fields={{ id: c.id, ...(c.active ? {} : { active: "on" }) }} variant="ghost" title={c.active ? `Switch ${c.code} off` : `Switch ${c.code} on`}>
                          {c.active ? "Switch off" : "Switch on"}
                        </ActionButton>{" "}
                        <Link href={`/admin/coupons/${c.id}`} className="adm-btn" data-size="sm">
                          Edit
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
