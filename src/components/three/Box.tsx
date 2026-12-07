"use client";

import { useEffect, useMemo, type RefObject } from "react";
import type { ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "@/lib/quality";
import { createLidTexture, createPaperBump, fontsReady, refreshLidTexture } from "./textures";

/** Outer size of the base tray and the lid shell, in scene units (the vial is 4.5 tall for comparison). */
export const BOX = { W: 3.6, H: 0.72, D: 0.84, T: 0.035, LID_H: 0.2, LID_PAD: 0.05 } as const;
export const LID_OPEN_ANGLE = (Math.PI * 115) / 180;
/** Where the lid's hinge sits in box space (back edge, a little below the rim so the lid wraps the tray). */
export const HINGE: [number, number, number] = [0, BOX.H - 0.16, -(BOX.D / 2 + BOX.LID_PAD)];

type Triple = [number, number, number];
interface SlabProps {
  size: Triple;
  pos: Triple;
  material: THREE.Material | THREE.Material[];
  rot?: Triple;
}
function Slab({ size, pos, material, rot }: SlabProps) {
  return (
    <mesh position={pos} rotation={rot} material={material}>
      <boxGeometry args={size} />
    </mesh>
  );
}

function drawLiner(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.62);
  g.addColorStop(0, "#b8171f");
  g.addColorStop(1, "#650a10");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // faint satin weave
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = "#000";
  for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 2, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#efe7d6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `italic 500 ${h * 0.3}px "Bodoni Moda Variable", Didot, Georgia, serif`;
  ctx.fillText("Wear the warning.", w / 2, h * 0.5);
}

function makeLinerTexture(aniso: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 512;
  drawLiner(canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

interface BoxProps extends Omit<ThreeElements["group"], "ref"> {
  quality?: Quality;
  /** receives the lid's hinge group: rotate it about X (negative) to open */
  lidRef: RefObject<THREE.Group | null>;
  smallPrint?: string;
}

/**
 * The BADDIE carton, built from primitives: a matte black tray lined in red satin with a felt insert and a ribbon
 * pull, and a hinged lid printed with the cream stencil wordmark. Origin is the middle of the tray's underside.
 */
export function Box({ quality = "high", lidRef, smallPrint = "EXTRAIT DE PARFUM · 10 ML", ...group }: BoxProps) {
  const high = quality === "high";
  const { W, H, D, T, LID_H, LID_PAD } = BOX;
  const LW = W + LID_PAD * 2;
  const LD = D + LID_PAD * 2;

  const res = useMemo(() => {
    const aniso = high ? 8 : 2;
    const bump = createPaperBump(512);
    const lidTex = createLidTexture(LW / LD, high ? 2048 : 1024, aniso, smallPrint);
    const linerTex = makeLinerTexture(aniso);
    const common = { bumpMap: bump, bumpScale: 0.5 };
    const outer: THREE.Material = high
      ? new THREE.MeshPhysicalMaterial({ color: "#0d0c0b", roughness: 0.74, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color("#3a342c"), ...common })
      : new THREE.MeshStandardMaterial({ color: "#0d0c0b", roughness: 0.8, ...common });
    const lidTop = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.7, ...common });
    const red = new THREE.MeshPhysicalMaterial({ color: "#a3131a", roughness: 0.36, sheen: 1, sheenColor: new THREE.Color("#ff6a70"), sheenRoughness: 0.35, side: THREE.BackSide });
    const redFront = new THREE.MeshPhysicalMaterial({ color: "#b3161d", roughness: 0.3, sheen: 1, sheenColor: new THREE.Color("#ff6a70"), sheenRoughness: 0.35 });
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const felt = new THREE.MeshStandardMaterial({ color: "#16130f", roughness: 1, bumpMap: bump, bumpScale: 1.4 });
    const liner = new THREE.MeshStandardMaterial({ map: linerTex, roughness: 0.32, metalness: 0.05 });
    // face order on a BoxGeometry: +x, -x, +y, -y, +z, -z
    const lidPlate = [outer, outer, lidTop, outer, outer, outer];
    const trayLining = [red, red, hidden, red, red, red];
    return { bump, lidTex, linerTex, outer, lidTop, red, redFront, hidden, felt, liner, lidPlate, trayLining };
  }, [high, LW, LD, smallPrint]);

  // the printed textures need the brand fonts: redraw once they have loaded
  useEffect(() => {
    let alive = true;
    void fontsReady().then(() => {
      if (!alive) return;
      refreshLidTexture(res.lidTex, LW / LD, smallPrint);
      drawLiner(res.linerTex.image as HTMLCanvasElement);
      res.linerTex.needsUpdate = true;
    });
    return () => {
      alive = false;
    };
  }, [res, LW, LD, smallPrint]);

  useEffect(
    () => () => {
      [res.bump, res.lidTex, res.linerTex].forEach((t) => t.dispose());
      [res.outer, res.lidTop, res.red, res.redFront, res.hidden, res.felt, res.liner].forEach((m) => m.dispose());
    },
    [res]
  );

  // inside the tray
  const Wi = W - 2 * T - 0.02;
  const Di = D - 2 * T - 0.02;
  const gap = 0.62;
  const sideD = (Di - gap) / 2;
  const blockTop = T + 0.16;
  const sideH = 0.3;

  return (
    <group {...group}>
      {/* ---- tray ---- */}
      <Slab size={[W, T, D]} pos={[0, T / 2, 0]} material={res.outer} />
      <Slab size={[W, H, T]} pos={[0, H / 2, D / 2 - T / 2]} material={res.outer} />
      <Slab size={[W, H, T]} pos={[0, H / 2, -D / 2 + T / 2]} material={res.outer} />
      <Slab size={[T, H, D - 2 * T]} pos={[-W / 2 + T / 2, H / 2, 0]} material={res.outer} />
      <Slab size={[T, H, D - 2 * T]} pos={[W / 2 - T / 2, H / 2, 0]} material={res.outer} />
      {/* red satin lining: an inner shell seen from inside, open at the top */}
      <mesh position={[0, T + (H - T) / 2, 0]} material={res.trayLining}>
        <boxGeometry args={[W - 2 * T - 0.004, H - T, D - 2 * T - 0.004]} />
      </mesh>
      {/* felt insert with a channel for the vial */}
      <Slab size={[Wi, 0.16, Di]} pos={[0, T + 0.08, 0]} material={res.felt} />
      <Slab size={[Wi, sideH, sideD]} pos={[0, blockTop + sideH / 2, gap / 2 + sideD / 2]} material={res.felt} />
      <Slab size={[Wi, sideH, sideD]} pos={[0, blockTop + sideH / 2, -gap / 2 - sideD / 2]} material={res.felt} />
      {/* ribbon pull: runs under where the vial rests and hangs over the front edge */}
      <Slab size={[0.13, 0.008, Di + 0.02]} pos={[0.62, blockTop + 0.004, 0]} material={res.redFront} />
      <Slab size={[0.13, 0.008, 0.2]} pos={[0.62, H - 0.004, D / 2 + 0.06]} material={res.redFront} rot={[0.25, 0, 0]} />

      {/* ---- lid, hinged at the back edge ---- */}
      <group ref={lidRef} position={HINGE}>
        <Slab size={[LW, T, LD]} pos={[0, LID_H - T / 2, LD / 2]} material={res.lidPlate} />
        <Slab size={[LW, LID_H - T, T]} pos={[0, (LID_H - T) / 2, LD - T / 2]} material={res.outer} />
        <Slab size={[LW, LID_H - T, T]} pos={[0, (LID_H - T) / 2, T / 2]} material={res.outer} />
        <Slab size={[T, LID_H - T, LD - 2 * T]} pos={[-LW / 2 + T / 2, (LID_H - T) / 2, LD / 2]} material={res.outer} />
        <Slab size={[T, LID_H - T, LD - 2 * T]} pos={[LW / 2 - T / 2, (LID_H - T) / 2, LD / 2]} material={res.outer} />
        {/* the red underside of the lid, printed */}
        <mesh position={[0, LID_H - T - 0.002, LD / 2]} rotation={[Math.PI / 2, 0, 0]} material={res.liner}>
          <planeGeometry args={[LW - 2 * T, LD - 2 * T]} />
        </mesh>
      </group>
    </group>
  );
}
