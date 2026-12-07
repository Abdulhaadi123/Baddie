import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A calm "nothing here yet" block with a way forward. */
export function EmptyState({ icon, title, text, children, className }: { icon?: ReactNode; title: string; text?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("card mx-auto flex max-w-xl flex-col items-center px-6 py-16 text-center sm:px-12", className)}>
      {icon && <span className="grid h-16 w-16 place-items-center rounded-full bg-fg/[0.06] text-fg [&_svg]:h-7 [&_svg]:w-7">{icon}</span>}
      <h2 className="display-md mt-7">{title}</h2>
      {text && <p className="lead mt-4 max-w-[40ch]">{text}</p>}
      {children && <div className="mt-9 flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  );
}
