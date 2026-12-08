import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/admin/ui";
import { getConfig } from "@/server/config";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  const mailConnected = getConfig().mailDriver !== "outbox";
  return (
    <>
      <h1>Reset your password</h1>
      <p className="muted" style={{ margin: "0.3rem 0 1.25rem" }}>
        Enter the email you sign in with and we will send you a link to choose a new password.
      </p>
      {!mailConnected && (
        <div style={{ marginBottom: "1rem" }}>
          <Notice tone="warn">
            Email sending is not connected yet, so reset links are not delivered. An owner can open the link from Team or Email outbox in the admin panel, or run <span className="mono">npm run admin:reset</span> on the server.
          </Notice>
        </div>
      )}
      <ForgotForm />
      <p className="muted" style={{ textAlign: "center", marginTop: "1rem" }}>
        <Link href="/admin/login" className="link">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
