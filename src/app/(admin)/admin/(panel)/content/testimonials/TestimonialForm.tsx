"use client";

import Link from "next/link";
import { AdminForm, CheckField, Input, Submit, Textarea, type FormAction } from "@/components/admin/forms";
import type { TestimonialRecord } from "@/server/db/schema";

export function TestimonialForm({ action, item }: { action: FormAction; item: TestimonialRecord | null }) {
  return (
    <AdminForm action={action}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Textarea label="What they said" name="quote" defaultValue={item?.quote} required rows={3} maxLength={400} placeholder="One roll and my whole commute smelled expensive." />
      <div className="adm-form-grid">
        <Input label="Name" name="name" defaultValue={item?.name} required maxLength={60} placeholder="Ayesha K." hint="A first name and initial is plenty." />
        <Input label="City" name="city" defaultValue={item?.city} optional maxLength={60} placeholder="Lahore" />
        <Input label="Fragrance" name="scent" defaultValue={item?.scent} optional maxLength={60} placeholder="Red Flag" />
      </div>
      <CheckField name="isSample" label="This is a sample line, not from a real customer" hint="The site marks sample lines as samples. Untick it only for a real quote you have permission to use." defaultChecked={item?.isSample ?? false} />
      <CheckField name="published" label="Show it on the site" defaultChecked={item?.published ?? true} />
      <div className="adm-form-actions">
        <Submit variant="primary">{item ? "Save changes" : "Add line"}</Submit>
        {item && (
          <Link href="/admin/content/testimonials" className="adm-btn" data-variant="ghost">
            Back to the list
          </Link>
        )}
      </div>
    </AdminForm>
  );
}
