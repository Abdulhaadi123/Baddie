"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";

/** A page crashed while rendering. The header and footer stay, and one click tries again. */
export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <>
      <PageIntro compact crumbs={[{ label: "Home", href: "/" }, { label: "Error" }]} eyebrow="Oops" title={<>Something <em>went wrong</em></>} />
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<TriangleAlert strokeWidth={1.4} />} title="We could not show this page" text="That is on us, not you. Try again, and if it keeps happening let us know.">
          <button type="button" onClick={reset} className="btn btn-solid btn-lg">
            Try again
          </button>
          <TLink href="/" className="btn btn-ghost btn-lg">
            Back to home
          </TLink>
        </EmptyState>
        {error.digest && <p className="micro mt-6 text-center">Reference: {error.digest}</p>}
      </div>
    </>
  );
}
