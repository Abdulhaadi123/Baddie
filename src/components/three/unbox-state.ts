/**
 * The numbers that describe the unboxing film at any moment. The React controller tweens them with GSAP; the 3D scene
 * reads them every frame. Keeping them in a plain object (not React state) means the animation never re-renders React.
 */
export interface UnboxAnim {
  /** camera shot, 0 (far) .. 4 (inspect). Stage 0 plays 0→1 slowly: the camera walks up to the box. */
  shot: number;
  /** lid opening, 0 closed .. 1 fully open */
  lid: number;
  /** vial leaving the tray: 0 lying inside .. 1 standing in front of the camera */
  lift: number;
  /** the box stepping back to make room: 0..1 */
  drop: number;
  /** the whole set sliding aside for the details panel: 0..1 */
  shift: number;
  /** inspect zoom, 1 .. ZOOM_MAX */
  zoom: number;
  /** extra turn of the vial from the visitor's drag (radians) */
  spin: number;
  /** tilt of the vial from the visitor's drag (radians) */
  tilt: number;
  /** studio light level, 0..1 */
  light: number;
}

export const ZOOM_MAX = 2.4;

export function makeAnim(): UnboxAnim {
  return { shot: 0, lid: 0, lift: 0, drop: 0, shift: 0, zoom: 1, spin: 0, tilt: 0, light: 0.35 };
}

export const STAGES = [
  { id: "approach", label: "The box" },
  { id: "open", label: "Open it" },
  { id: "reveal", label: "The reveal" },
  { id: "inspect", label: "Inspect" },
  { id: "home", label: "Take it home" },
] as const;
export type StageIndex = 0 | 1 | 2 | 3 | 4;
