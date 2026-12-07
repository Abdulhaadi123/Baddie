import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Price with a struck-through "was" price when on sale. */
export function Price({ price, compareAt, className, size = "md" }: { price: number; compareAt?: number; className?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={cn("tnum inline-flex items-baseline gap-2.5", size === "lg" && "text-2xl", size === "sm" && "text-[0.88rem]", className)}>
      <span className={compareAt ? "text-fg" : undefined}>{formatPKR(price)}</span>
      {compareAt && compareAt > price && (
        <>
          <s className="text-[0.8em] text-muted">{formatPKR(compareAt)}</s>
          <span className="sr-only">on sale</span>
        </>
      )}
    </span>
  );
}
