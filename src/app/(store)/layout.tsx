import type { ReactNode } from "react";
import { Shell } from "@/components/shell/Shell";

/** Every customer-facing page lives in this group and shares the shell (header, menu, bag, footer). */
export default function StoreLayout({ children }: { children: ReactNode }) {
  return <Shell>{children}</Shell>;
}
