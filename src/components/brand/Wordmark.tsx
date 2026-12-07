import type { SVGProps } from "react";
import { GLYPHS, WORDMARK_VIEWBOX } from "./wordmark-paths";

interface WordmarkProps extends Omit<SVGProps<SVGSVGElement>, "viewBox"> {
  /** accessible name; pass `null` when the mark is decorative */
  label?: string | null;
}

/**
 * The BADDIE stencil wordmark as an inline SVG. It takes its colour from `currentColor`, so it works on any surface.
 * Each letter is its own `<g data-letter>` so the loader and hero can animate them one by one.
 */
export function Wordmark({ label = "BADDIE", className, ...rest }: WordmarkProps) {
  return (
    <svg
      viewBox={`0 0 ${WORDMARK_VIEWBOX.w} ${WORDMARK_VIEWBOX.h}`}
      fill="currentColor"
      role={label ? "img" : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
      className={className}
      {...rest}
    >
      {GLYPHS.map((g, i) => (
        <g key={`${g.char}-${i}`} data-letter={i} transform={`translate(${g.x} 0)`}>
          <path d={g.d} />
        </g>
      ))}
    </svg>
  );
}

/** The lone "B" of the wordmark in a square: favicon, avatar, small marks. */
export function Monogram({ className, ...rest }: Omit<SVGProps<SVGSVGElement>, "viewBox">) {
  const b = GLYPHS[0];
  return (
    <svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <g transform="translate(14 14) scale(0.72)">
        <path d={b.d} />
      </g>
    </svg>
  );
}
