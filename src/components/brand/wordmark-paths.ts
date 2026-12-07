/**
 * The BADDIE stencil wordmark, rebuilt as vector geometry from the supplied packaging photography.
 *
 * Every letter is a set of separate pieces (a stem plus its bowls or arms) split by a small stencil gap, which is the
 * signature of the printed wordmark on the boxes. Coordinates share one 100-unit cap height, so the whole mark is a
 * single `viewBox="0 0 439 100"`.
 *
 * NOTE FOR THE BRAND TEAM: this is a faithful redraw, not the master artwork. If you have the official vector logo,
 * replace `GLYPHS` below (or `Wordmark.tsx`) with it and every place on the site (header, loader, 3D box, bottle label,
 * favicon) updates automatically.
 */

export const WORDMARK_VIEWBOX = { w: 439, h: 100 } as const;

export interface Glyph {
  /** which letter this is (for animation and accessibility) */
  char: string;
  /** x offset inside the wordmark */
  x: number;
  /** SVG path data in the glyph's own coordinates (origin top-left, 100 units tall) */
  d: string;
}

const STEM = "M0,0H18V100H0Z";
const D_BOWL = "M24,0H45A31,50 0 0 1 45,100H24V82H44A14,32 0 0 0 44,18H24Z";

export const GLYPHS: Glyph[] = [
  {
    char: "B",
    x: 0,
    d:
      STEM +
      "M24,0H48A24,23.5 0 0 1 48,47H24V29H46A8,5.5 0 0 0 46,18H24Z" +
      "M24,53H46A26,23.5 0 0 1 46,100H24V82H46A8,5.5 0 0 0 46,71H24Z",
  },
  {
    char: "A",
    x: 81,
    d: "M0,100L36,0H43V45.8L22,100Z" + "M92,100L56,0H49V45.8L70,100Z" + "M40.9,64H51.1L57.3,80H34.7Z",
  },
  { char: "D", x: 182, d: STEM + D_BOWL },
  { char: "D", x: 267, d: STEM + D_BOWL },
  { char: "I", x: 352, d: STEM },
  { char: "E", x: 379, d: STEM + "M24,0H60V18H24Z" + "M24,41H56V59H24Z" + "M24,82H60V100H24Z" },
];

/** Draw the wordmark into a 2D canvas context. (x, y) is the top-left corner; `height` is the cap height. Returns the drawn width. */
export function drawWordmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  color: string
): number {
  const s = height / WORDMARK_VIEWBOX.h;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  for (const g of GLYPHS) {
    ctx.save();
    ctx.translate(g.x, 0);
    ctx.fill(new Path2D(g.d));
    ctx.restore();
  }
  ctx.restore();
  return WORDMARK_VIEWBOX.w * s;
}
