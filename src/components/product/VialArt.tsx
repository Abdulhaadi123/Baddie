import { useId } from "react";
import type { VialSpec } from "@/components/three/vial-spec";
import { cn } from "@/lib/cn";

/**
 * A flat vector portrait of the roll-on, drawn from the same spec as the 3D model. It is the poster shown while a 3D
 * scene wakes up, the fallback when WebGL is unavailable, and the stand-in if a studio render is ever missing.
 */
export function VialArt({ spec, className, glow = true }: { spec: VialSpec; className?: string; glow?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const g = (n: string) => `${uid}-${n}`;
  const [l1, l2] = spec.name;
  const nameColor = spec.nameColor ?? "#f4eee2";
  return (
    <svg viewBox="0 0 300 400" role="img" aria-label={`${l1} ${l2} roll-on`} className={cn("h-full w-full", className)}>
      <defs>
        <radialGradient id={g("glow")} cx="50%" cy="48%" r="50%">
          <stop offset="0" stopColor={spec.liquid} stopOpacity="0.34" />
          <stop offset="0.55" stopColor={spec.accent} stopOpacity="0.1" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g("chrome")} x1="0" x2="1">
          <stop offset="0" stopColor="#5c6068" />
          <stop offset="0.22" stopColor="#e9edf2" />
          <stop offset="0.4" stopColor="#ffffff" />
          <stop offset="0.62" stopColor="#a3a8b0" />
          <stop offset="1" stopColor="#3f434a" />
        </linearGradient>
        <linearGradient id={g("brass")} x1="0" x2="1">
          <stop offset="0" stopColor="#6e5326" />
          <stop offset="0.35" stopColor="#f0d28c" />
          <stop offset="0.65" stopColor="#b88f45" />
          <stop offset="1" stopColor="#5a4320" />
        </linearGradient>
        <linearGradient id={g("glass")} x1="0" x2="1">
          <stop offset="0" stopColor={spec.liquid} stopOpacity="0.55" />
          <stop offset="0.3" stopColor={spec.liquid} stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#fff2c8" stopOpacity="0.9" />
          <stop offset="1" stopColor={spec.liquid} stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id={g("sleeve")} x1="0" x2="1">
          <stop offset="0" stopColor="#050404" />
          <stop offset="0.3" stopColor="#2a2621" />
          <stop offset="0.5" stopColor="#12100e" />
          <stop offset="1" stopColor="#040303" />
        </linearGradient>
        <linearGradient id={g("floor")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {glow && <ellipse cx="150" cy="190" rx="150" ry="190" fill={`url(#${g("glow")})`} />}
      <ellipse cx="150" cy="372" rx="62" ry="7" fill="#000" opacity="0.55" />
      <rect x="110" y="372" width="80" height="22" fill={`url(#${g("floor")})`} opacity="0.5" transform="translate(0 0)" />

      {/* chrome cap */}
      <path d="M114 98V42a10 10 0 0 1 10-10h52a10 10 0 0 1 10 10v56z" fill={`url(#${g("chrome")})`} />
      <path d="M114 62h72M114 80h72" stroke="#000" strokeOpacity="0.14" strokeWidth="0.8" />
      {/* brass rings */}
      <rect x="110" y="98" width="80" height="7" fill={`url(#${g("brass")})`} />
      <rect x="110" y="299" width="80" height="7" fill={`url(#${g("brass")})`} />
      {/* amber glass ends */}
      <rect x="112" y="105" width="76" height="35" fill={`url(#${g("glass")})`} />
      <rect x="112" y="306" width="76" height="34" fill={`url(#${g("glass")})`} />
      <path d="M126 340h48l-6 12h-36z" fill={`url(#${g("chrome")})`} />
      {/* matte sleeve */}
      <rect x="108" y="140" width="84" height="159" fill={`url(#${g("sleeve")})`} />
      <rect x="112" y="142" width="3" height="155" fill="#fff" opacity="0.12" />

      {/* vertical print, reading down the vial like the real sleeve */}
      <g fontFamily="Archivo Variable, Archivo, Helvetica, Arial, sans-serif" fontWeight="800" textAnchor="middle">
        <text transform="translate(127 220) rotate(90)" fontSize="6" letterSpacing="1.6" fill={spec.accent}>
          {spec.concentration}
        </text>
        <text transform="translate(143 220) rotate(90)" fontSize="15" letterSpacing="2.4" fill={nameColor}>
          {l1}
        </text>
        <text transform="translate(167 220) rotate(90)" fontSize="26" letterSpacing="3" fill={nameColor}>
          {l2}
        </text>
        <text transform="translate(181 220) rotate(90)" fontSize="5.5" letterSpacing="2.6" fill={spec.accent}>
          BADDIE
        </text>
      </g>
    </svg>
  );
}
