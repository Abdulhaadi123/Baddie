"use client";

import { AdminForm, Input, Submit } from "@/components/admin/forms";
import { renameAction } from "./actions";

export function NameForm({ name, email, role }: { name: string; email: string; role: string }) {
  return (
    <AdminForm action={renameAction}>
      <Input label="Your name" name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="name" />
      <Input label="Email" value={email} readOnly hint="Sign-in emails go here. To change it, ask an owner to invite you again with the new address." />
      <Input label="Role" value={role} readOnly />
      <Submit variant="primary">Save name</Submit>
    </AdminForm>
  );
}
