"use client";

import { AdminForm, Input, Submit, type FormAction } from "@/components/admin/forms";

export function AddSubscriberForm({ action }: { action: FormAction }) {
  return (
    <AdminForm action={action}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "0.7rem", alignItems: "end" }}>
        <Input label="Add an address" name="email" type="email" required autoComplete="off" placeholder="name@example.com" hint="Only add people who asked to hear from you." />
        <div style={{ paddingBottom: "1.45rem" }}>
          <Submit>Add</Submit>
        </div>
      </div>
    </AdminForm>
  );
}
