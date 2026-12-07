"use client";

import { forwardRef, useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ThreeElements } from "@react-three/fiber";
import type { Quality } from "@/lib/quality";
import { createVialLabelTexture, fontsReady, refreshVialLabel } from "./textures";
import type { VialSpec } from "./vial-spec";

/**
 * The BADDIE roll-on vial, modelled from the supplied photography.
 *
 * Anatomy (bottom to top, units where the sleeve diameter is 1): glass base with liquid, brass ring, matte black printed
 * sleeve, brass ring, glass neck with liquid, brass ring, polished chrome cap. Total height 4.5, centred on the origin
 * with its axis along Y.
 */
export const VIAL_HEIGHT = 4.5;
export const VIAL_RADIUS = 0.5;

const Y = {
  base: 0,
  baseH: 0.3,
  ring1: 0.3,
  sleeve: 0.32,
  sleeveH: 2.58,
  ring2: 2.9,
  neck: 2.92,
  neckH: 0.3,
  ring3: 3.22,
  cap: 3.24,
  capH: 1.26,
  ringH: 0.04,
} as const;

function lathe(points: [number, number][], segments: number) {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  );
}

interface VialProps extends Omit<ThreeElements["group"], "ref"> {
  spec: VialSpec;
  quality?: Quality;
}

export const Vial = forwardRef<THREE.Group, VialProps>(function Vial({ spec, quality = "high", ...group }, ref) {
  const high = quality === "high";
  const seg = high ? 96 : 48;

  const parts = useMemo(() => {
    const geo = {
      baseGlass: lathe(
        [
          [0, 0],
          [0.37, 0],
          [0.45, 0.012],
          [0.479, 0.05],
          [0.48, Y.baseH],
        ],
        seg
      ),
      baseLiquid: new THREE.CylinderGeometry(0.44, 0.44, 0.235, seg, 1),
      sleeve: new THREE.CylinderGeometry(VIAL_RADIUS, VIAL_RADIUS, Y.sleeveH, seg, 1),
      ring: (r: number) => new THREE.CylinderGeometry(r, r, Y.ringH, seg, 1),
      neckGlass: lathe(
        [
          [0.452, 0],
          [0.462, 0.012],
          [0.462, Y.neckH - 0.012],
          [0.452, Y.neckH],
        ],
        seg
      ),
      neckLiquid: new THREE.CylinderGeometry(0.425, 0.425, 0.25, seg, 1),
      cap: lathe(
        [
          [0, 0],
          [0.455, 0],
          [0.462, 0.012],
          [0.462, 0.1],
          [0.452, 0.112],
          [0.44, 0.13],
          [0.44, 1.17],
          [0.436, 1.205],
          [0.418, 1.235],
          [0.388, 1.252],
          [0.35, 1.26],
          [0, 1.26],
        ],
        seg
      ),
    };

    const mat = {
      glass: high
        ? new THREE.MeshPhysicalMaterial({
            color: "#ffffff",
            metalness: 0,
            roughness: 0.03,
            transmission: 1,
            thickness: 0.35,
            ior: 1.5,
            clearcoat: 1,
            clearcoatRoughness: 0.04,
            envMapIntensity: 1.5,
            attenuationColor: new THREE.Color(spec.liquid),
            attenuationDistance: 2.4,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color: "#ffffff",
            metalness: 0.1,
            roughness: 0.06,
            transparent: true,
            opacity: 0.2,
            envMapIntensity: 1.7,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
      liquid: new THREE.MeshStandardMaterial({
        color: spec.liquid,
        emissive: spec.liquid,
        emissiveIntensity: 0.2,
        roughness: 0.18,
        metalness: 0,
        envMapIntensity: 1.1,
      }),
      chrome: new THREE.MeshStandardMaterial({ color: "#f4f6fa", metalness: 1, roughness: 0.1, envMapIntensity: 1.7 }),
      brass: new THREE.MeshStandardMaterial({ color: "#c9a45a", metalness: 1, roughness: 0.26, envMapIntensity: 1.3 }),
      sleeve: new THREE.MeshPhysicalMaterial({
        color: "#ffffff",
        roughness: 0.46,
        metalness: 0.12,
        clearcoat: 0.55,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.95,
      }),
    };
    return { geo, mat };
    // the liquid colour is part of the look, so rebuild when it changes
  }, [high, seg, spec.liquid]);

  // The printed sleeve texture is painted once and repainted when the brand fonts finish loading.
  const label = useMemo(() => createVialLabelTexture(spec, high ? 2048 : 1024, high ? 8 : 2), [spec, high]);
  useEffect(() => {
    let alive = true;
    fontsReady().then(() => {
      if (alive) refreshVialLabel(label, spec);
    });
    return () => {
      alive = false;
    };
  }, [label, spec]);

  useEffect(() => {
    parts.mat.sleeve.map = label;
    parts.mat.sleeve.needsUpdate = true;
  }, [parts, label]);

  useEffect(() => {
    return () => {
      Object.values(parts.geo).forEach((g) => typeof g !== "function" && g.dispose());
      Object.values(parts.mat).forEach((m) => m.dispose());
    };
  }, [parts]);
  useEffect(() => () => label.dispose(), [label]);

  const ring = useMemo(() => [parts.geo.ring(0.492), parts.geo.ring(0.468), parts.geo.ring(0.468)], [parts]);
  useEffect(() => () => ring.forEach((g) => g.dispose()), [ring]);

  const o = -VIAL_HEIGHT / 2;
  return (
    <group ref={ref} {...group}>
      <group position={[0, o, 0]}>
        {/* base glass + liquid */}
        <mesh geometry={parts.geo.baseLiquid} material={parts.mat.liquid} position={[0, 0.03 + 0.1175, 0]} />
        <mesh geometry={parts.geo.baseGlass} material={parts.mat.glass} position={[0, Y.base, 0]} renderOrder={2} />
        <mesh geometry={ring[0]} material={parts.mat.brass} position={[0, Y.ring1 + Y.ringH / 2, 0]} />
        {/* printed sleeve: rotated so the centre of the label faces +Z */}
        <mesh geometry={parts.geo.sleeve} material={parts.mat.sleeve} position={[0, Y.sleeve + Y.sleeveH / 2, 0]} rotation={[0, Math.PI, 0]} />
        <mesh geometry={ring[1]} material={parts.mat.brass} position={[0, Y.ring2 + Y.ringH / 2, 0]} />
        {/* neck glass + liquid */}
        <mesh geometry={parts.geo.neckLiquid} material={parts.mat.liquid} position={[0, Y.neck + 0.025 + 0.125, 0]} />
        <mesh geometry={parts.geo.neckGlass} material={parts.mat.glass} position={[0, Y.neck, 0]} renderOrder={2} />
        <mesh geometry={ring[2]} material={parts.mat.brass} position={[0, Y.ring3 + Y.ringH / 2, 0]} />
        {/* chrome cap */}
        <mesh geometry={parts.geo.cap} material={parts.mat.chrome} position={[0, Y.cap, 0]} />
      </group>
    </group>
  );
});
