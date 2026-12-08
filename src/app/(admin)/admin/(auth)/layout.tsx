import type { ReactNode } from "react";

/** The plain centred card used by sign-in, password reset and the forced password change. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="adm-auth">
      <div className="adm-auth-card">
        <div className="adm-auth-brand">
          <b>BADDIE</b>
          <span>Admin</span>
        </div>
        {children}
      </div>
    </main>
  );
}
