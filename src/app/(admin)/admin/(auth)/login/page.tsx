import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice, one, type SearchParams } from "@/components/admin/ui";
import { getStaffSession } from "@/server/auth/dal";
import { safeAdminPath } from "@/server/auth/paths";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const REASONS: Record<string, { tone?: "ok" | "warn"; text: string }> = {
  expired: { tone: "warn", text: "Your session has ended. Please sign in again." },
  "signed-out": { tone: "ok", text: "You have been signed out." },
  reset: { tone: "ok", text: "Your password has been changed. Sign in with the new one." },
  changed: { tone: "ok", text: "Password changed. Sign in again to continue." },
};

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeAdminPath(one(params.next));
  // someone who is already signed in has no use for this page
  const session = await getStaffSession();
  if (session) redirect(session.staff.mustChangePassword ? "/admin/change-password" : next);

  const reason = REASONS[one(params.reason)];
  return (
    <>
      <h1>Sign in</h1>
      <p className="muted" style={{ margin: "0.3rem 0 1.25rem" }}>
        For the BADDIE team. Customers sign in on the shop.
      </p>
      {reason && (
        <div style={{ marginBottom: "1rem" }}>
          <Notice tone={reason.tone}>{reason.text}</Notice>
        </div>
      )}
      <LoginForm next={next} />
    </>
  );
}
