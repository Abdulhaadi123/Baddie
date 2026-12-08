import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · BADDIE Admin" },
  robots: { index: false, follow: false, nocache: true },
};

/** Everything under /admin is personal and live: never prerendered, never cached. */
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <div className="adm">{children}</div>;
}
