import type { Metadata } from "next";
import Link from "next/link";
import { Notice, one, type SearchParams } from "@/components/admin/ui";
import { getContext } from "@/server/context";
import { isStaffResetTokenValid } from "@/server/services/staff";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const token = one((await searchParams).token);
  const valid = await isStaffResetTokenValid(await getContext(), token);
  return (
    <>
      <h1>Choose a new password</h1>
      {valid ? (
        <>
          <p className="muted" style={{ margin: "0.3rem 0 1.25rem" }}>
            This also signs you out everywhere else.
          </p>
          <ResetForm token={token} />
        </>
      ) : (
        <div style={{ marginTop: "1rem" }}>
          <Notice tone="warn">This link has expired or has already been used.</Notice>
          <p style={{ marginTop: "1rem" }}>
            <Link href="/admin/forgot-password" className="adm-btn" data-variant="primary">
              Get a new link
            </Link>
          </p>
        </div>
      )}
      <p className="muted" style={{ textAlign: "center", marginTop: "1rem" }}>
        <Link href="/admin/login" className="link">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
