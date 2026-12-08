import type { ReactNode } from "react";

/** Printable pages (packing slips): the content only, with no sidebar. Every page here checks the staff session itself. */
export default function PrintLayout({ children }: { children: ReactNode }) {
  return <main className="adm-print">{children}</main>;
}
