import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { saveCouponAction } from "../actions";
import { CouponForm } from "../CouponForm";

export const metadata: Metadata = { title: "New coupon" };

export default async function NewCouponPage() {
  await requireStaffPage("coupons:manage");
  return (
    <>
      <PageHead title="New code" crumb={{ href: "/admin/coupons", label: "Coupons" }} />
      <CouponForm action={saveCouponAction} coupon={null} />
    </>
  );
}
