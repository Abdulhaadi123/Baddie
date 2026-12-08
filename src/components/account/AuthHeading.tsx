import type { ReactNode } from "react";

/** The two-line heading inside the auth card. */
export function AuthHeading({ title, text }: { title: ReactNode; text?: ReactNode }) {
  return (
    <header className="mb-7">
      <h2 className="display-md">{title}</h2>
      {text && <p className="lead mt-3 max-w-[44ch]">{text}</p>}
    </header>
  );
}
