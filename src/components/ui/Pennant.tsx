import { cn } from "@/lib/cn";

/** The little red flag: BADDIE's one recurring symbol. Used as a bullet, a separator and a progress marker. */
export function Pennant({ className, ...rest }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 12 16" fill="currentColor" aria-hidden="true" className={cn("inline-block h-[1em] w-[0.75em] shrink-0", className)} {...rest}>
      <path d="M1 0h1.4v16H1z" />
      <path d="M2.4 1.2 11.5 4.6 2.4 8z" />
    </svg>
  );
}
