"use client";

import { useState } from "react";
import { AdminForm, Input, Select, Submit, type FormAction } from "@/components/admin/forms";
import { STOCK_REASONS } from "@/lib/product-meta";

/** One size's count: add, remove or recount, with the reason written down so the history makes sense later. */
export function StockForm({ action, productId, variantId }: { action: FormAction; productId: string; variantId: string | null }) {
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const reasons = STOCK_REASONS.filter((r) => (mode === "set" ? r.id === "correction" : mode === "add" ? r.sign !== "remove" : r.sign !== "add"));
  return (
    <AdminForm action={action} className="adm-stockform">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variantId ?? ""} />
      <div className="adm-stockform-row">
        <Select label="I want to" name="mode" defaultValue="add" onChange={(e) => setMode(e.target.value as typeof mode)} options={[{ value: "add", label: "Add stock" }, { value: "remove", label: "Remove stock" }, { value: "set", label: "Set the count to" }]} />
        <Input label={mode === "set" ? "New count" : "How many"} name="amount" inputMode="numeric" placeholder="0" required />
        <Select key={mode} label="Because" name="reason" defaultValue={reasons[0]?.id} options={reasons.map((r) => ({ value: r.id, label: r.label }))} />
        <Input label="Note" name="note" optional maxLength={200} placeholder="Batch 14, counted by Sana" />
        <Submit variant="primary">Apply</Submit>
      </div>
    </AdminForm>
  );
}
