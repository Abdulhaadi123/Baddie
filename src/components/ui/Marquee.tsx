import { cn } from "@/lib/cn";
import { Pennant } from "./Pennant";

interface MarqueeProps {
  items: readonly string[];
  className?: string;
  itemClassName?: string;
  /** seconds for one full loop */
  duration?: number;
}

/** Endless strip of big type separated by red pennants. Pauses on hover; static for reduced-motion visitors. */
export function Marquee({ items, className, itemClassName, duration = 42 }: MarqueeProps) {
  const row = (hidden: boolean) => (
    <div className="flex shrink-0 items-center" aria-hidden={hidden ? true : undefined}>
      {items.map((text, i) => (
        <span key={`${text}-${i}`} className={cn("flex items-center", itemClassName)}>
          <span>{text}</span>
          <Pennant className="mx-[0.9em] h-[0.55em] w-auto text-flag" />
        </span>
      ))}
    </div>
  );
  return (
    <div className={cn("marquee overflow-hidden whitespace-nowrap", className)} style={{ ["--marquee-duration" as string]: `${duration}s` }}>
      <div className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
