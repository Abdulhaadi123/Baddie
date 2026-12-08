import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice } from "@/components/admin/ui";
import { requireStaffForPasswordChange } from "@/server/auth/dal";
import { PasswordForm } from "./PasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

/** Where accounts created or reset by an owner land first: nothing else works until they pick their own password. */
export default async function ChangePasswordPage() {
  const { staff } = await requireStaffForPasswordChange();
  if (!staff.mustChangePassword) redirect("/admin/account");
  return (
    <>
      <h1>Choose your own password</h1>
      <div style={{ margin: "0.9rem 0 1.25rem" }}>
        <Notice tone="warn">Hi {staff.name.split(" ")[0]}. Your account was set up with a temporary password. Choose one only you know before you continue.</Notice>
      </div>
      <PasswordForm />
    </>
  );
}
