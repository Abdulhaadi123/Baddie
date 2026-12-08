"use client";

import { AdminForm, Submit, Textarea, type FormAction } from "@/components/admin/forms";

export function NoteForm({ action, id, note }: { action: FormAction; id: string; note: string }) {
  return (
    <AdminForm action={action}>
      <input type="hidden" name="id" value={id} />
      <Textarea label="Private note" name="note" defaultValue={note} rows={3} maxLength={1000} optional hint="Only your team sees this: what you promised, who is handling it." />
      <Submit>Save note</Submit>
    </AdminForm>
  );
}
