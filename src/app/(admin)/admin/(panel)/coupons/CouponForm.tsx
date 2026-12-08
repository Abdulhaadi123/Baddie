"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminForm, CheckField, Input, Select, Submit, type FormAction } from "@/components/admin/forms";
import { Card } from "@/components/admin/ui";
import { COUPON_TYPES, type CouponType } from "@/lib/commerce/coupons";
import { storeDay } from "@/lib/format";
import type { CouponRecord } from "@/server/db/schema";

export function CouponForm({ action, coupon }: { action: FormAction; coupon: CouponRecord | null }) {
  const [type, setType] = useState<CouponType>(coupon?.type ?? "percent");
  const hint = COUPON_TYPES.find((t) => t.id === type)?.hint;
  return (
    <AdminForm action={action}>
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <Card title="The code">
        <div className="adm-form">
          <div className="adm-form-grid">
            <Input label="Code" name="code" defaultValue={coupon?.code} required maxLength={24} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="WELCOME10" hint="What customers type. Letters and numbers; capitals are added for you." style={{ textTransform: "uppercase" }} />
            <Input label="Label" name="label" defaultValue={coupon?.label} optional maxLength={80} placeholder="10% off your first order" hint="Shown in the bag. Leave empty and the shop writes one." />
          </div>
          <CheckField name="active" label="Switched on" hint="Untick to stop it working without deleting it." defaultChecked={coupon?.active ?? true} />
        </div>
      </Card>
      <Card title="The discount">
        <div className="adm-form">
          <Select label="What it does" name="type" defaultValue={type} options={COUPON_TYPES.map((t) => ({ value: t.id, label: t.label }))} onChange={(e) => setType(e.target.value as CouponType)} hint={hint} />
          <div className="adm-form-grid">
            {type !== "free-shipping" && <Input label={type === "percent" ? "Percentage off" : "Rupees off"} name="value" inputMode="numeric" defaultValue={coupon && coupon.type !== "free-shipping" ? String(coupon.value) : ""} required placeholder={type === "percent" ? "10" : "500"} />}
            {type === "percent" && <Input label="Largest discount (Rs)" name="maxDiscount" inputMode="numeric" defaultValue={coupon?.maxDiscount ? String(coupon.maxDiscount) : ""} optional placeholder="2000" hint="A cap in rupees, so a big bag does not give away too much." />}
            <Input label="Smallest order (Rs)" name="minSubtotal" inputMode="numeric" defaultValue={String(coupon?.minSubtotal ?? 0)} hint="Worked out after sale prices, before delivery. 0 for none." />
          </div>
        </div>
      </Card>
      <Card title="When and how often">
        <div className="adm-form">
          <div className="adm-form-grid">
            <Input label="Starts on" name="startsAt" type="date" defaultValue={coupon?.startsAt ? storeDay(coupon.startsAt) : ""} optional hint="Empty means it works straight away." />
            <Input label="Ends on" name="endsAt" type="date" defaultValue={coupon?.endsAt ? storeDay(coupon.endsAt) : ""} optional hint="The whole of that day counts. Empty means no end." />
            <Input label="Most uses in total" name="usageLimit" inputMode="numeric" defaultValue={coupon?.usageLimit ? String(coupon.usageLimit) : ""} optional placeholder="200" hint={coupon ? `Used ${coupon.usedCount} ${coupon.usedCount === 1 ? "time" : "times"} so far.` : "Empty means no limit."} />
          </div>
          <CheckField name="featured" label="Promote it on the home page" hint="Shown in the offers block while the code is live." defaultChecked={coupon?.featured} />
        </div>
      </Card>
      <div className="adm-savebar">
        <Submit variant="primary">{coupon ? "Save changes" : "Create code"}</Submit>
        <Link href="/admin/coupons" className="adm-btn" data-variant="ghost">
          {coupon ? "Back to coupons" : "Cancel"}
        </Link>
      </div>
    </AdminForm>
  );
}
