import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Card, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { deleteCouponAction, saveCouponAction } from "../actions";
import { CouponForm } from "../CouponForm";

export const metadata: Metadata = { title: "Edit coupon" };

export default async function EditCouponPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("coupons:manage");
  const { id } = await params;
  const coupon = await ctx.db.get("coupons", id);
  if (!coupon) notFound();
  const sp = await searchParams;
  return (
    <>
      <PageHead title={coupon.code} crumb={{ href: "/admin/coupons", label: "Coupons" }} sub={`Used ${coupon.usedCount} ${coupon.usedCount === 1 ? "time" : "times"}`} />
      {one(sp.notice) === "created" && <Notice tone="ok">Code created.</Notice>}
      <CouponForm action={saveCouponAction} coupon={coupon} />
      <Card title="Delete this code" className="adm-danger">
        <p className="muted" style={{ marginBottom: "0.8rem" }}>Only a code nobody has used can be deleted. Otherwise switch it off above: past orders keep their record of it.</p>
        <ActionButton action={deleteCouponAction} fields={{ id: coupon.id }} variant="danger" size="md" confirm={`Delete ${coupon.code}?`}>
          Delete code
        </ActionButton>
      </Card>
    </>
  );
}
