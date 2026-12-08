"use client";

import Link from "next/link";
import { PlaceholderHint } from "@/components/admin/PlaceholderHint";
import { AdminForm, CheckField, Input, Submit, Textarea, type FormAction } from "@/components/admin/forms";
import type { FaqRecord } from "@/server/db/schema";

export function FaqForm({ action, item, groups }: { action: FormAction; item: FaqRecord | null; groups: string[] }) {
  return (
    <AdminForm action={action}>
      {item && <input type="hidden" name="id" value={item.id} />}
      <Input label="Heading" name="group" list="faq-groups" defaultValue={item?.group} required maxLength={60} placeholder="Delivery" hint="Pick an existing heading or type a new one. Questions with the same heading sit together." />
      <datalist id="faq-groups">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <Input label="Question" name="q" defaultValue={item?.q} required maxLength={200} placeholder="How long does delivery take?" />
      <Textarea label="Answer" name="a" defaultValue={item?.a} required rows={5} maxLength={2000} placeholder="Standard delivery takes {{standardEta}}." hint="Plain text. Separate paragraphs with a blank line." />
      <PlaceholderHint />
      <div className="adm-form-grid">
        <Input label="Link label" name="linkLabel" defaultValue={item?.linkLabel} optional maxLength={40} placeholder="Track an order" />
        <Input label="Link address" name="linkHref" defaultValue={item?.linkHref} optional maxLength={200} placeholder="/track-order" hint="A page on this shop, starting with /." />
      </div>
      <CheckField name="published" label="Show it on the site" defaultChecked={item?.published ?? true} />
      <div className="adm-form-actions">
        <Submit variant="primary">{item ? "Save changes" : "Add question"}</Submit>
        {item && (
          <Link href="/admin/content/faq" className="adm-btn" data-variant="ghost">
            Back to the list
          </Link>
        )}
      </div>
    </AdminForm>
  );
}
