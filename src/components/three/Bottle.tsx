"use client";

import { forwardRef, useEffect, useMemo, useRef, type ForwardedRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ThreeElements } from "@react-three/fiber";
import type { Quality } from "@/lib/quality";
import { Box } from "./Box";
import { createPlateTexture, fontsReady, refreshPlate } from "./textures";
import { Vial } from "./Vial";
import type { Trim, VialSpec } from "./vial-spec";

/** Every bottle is about this tall and no wider than ~1.1, so they all lie in the same box and stand on the same stage. */
export const BOTTLE_HEIGHT = 4.5;

const TRIMS: Record<Trim, { color: string; metalness: number; roughness: number }> = {
  chrome: { color: "#f4f6fa", metalness: 1, roughness: 0.1 },
  gold: { color: "#d4aa5a", metalness: 1, roughness: 0.2 },
  black: { color: "#0d0c0b", metalness: 0.25, roughness: 0.4 },
  rose: { color: "#d99a86", metalness: 1, roughness: 0.2 },
};

export interface BottleProps extends Omit<ThreeElements["group"], "ref"> {
  spec: VialSpec;
  quality?: Quality;
}
type ShapeProps = BottleProps & { groupRef?: ForwardedRef<THREE.Group> };

/** Glass, liquid, metals and the label material, shared by every spray bottle. */
function useKit(spec: VialSpec, quality: Quality) {
  const high = quality === "high";
  const kit = useMemo(() => {
    const t = TRIMS[spec.trim ?? "black"];
    return {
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
            attenuationDistance: 1.1,
          })
        : new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.22, envMapIntensity: 1.7, depthWrite: false }),
      liquid: new THREE.MeshStandardMaterial({ color: spec.liquid, emissive: spec.liquid, emissiveIntensity: 0.22, roughness: 0.18, envMapIntensity: 1.1 }),
      trim: new THREE.MeshStandardMaterial({ color: t.color, metalness: t.metalness, roughness: t.roughness, envMapIntensity: 1.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: "#f4f6fa", metalness: 1, roughness: 0.1, envMapIntensity: 1.7 }),
      brass: new THREE.MeshStandardMaterial({ color: "#c9a45a", metalness: 1, roughness: 0.26, envMapIntensity: 1.3 }),
      label: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.5, metalness: 0.1, clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 0.95 }),
    };
  }, [high, spec.liquid, spec.trim]);
  useEffect(() => () => Object.values(kit).forEach((m) => m.dispose()), [kit]);
  return kit;
}

/** The printed label as a texture, repainted once the brand fonts have loaded. */
function usePlate(spec: VialSpec, aspect: number, high: boolean) {
  const tex = useMemo(() => createPlateTexture(spec, aspect, high ? 1024 : 512, high ? 8 : 2), [spec, aspect, high]);
  useEffect(() => {
    let alive = true;
    fontsReady().then(() => alive && refreshPlate(tex, spec));
    return () => {
      alive = false;
    };
  }, [tex, spec]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** Puts the printed label on the label material. */
function useLabel(kit: ReturnType<typeof useKit>, plate: THREE.Texture) {
  useEffect(() => {
    kit.label.map = plate;
    kit.label.needsUpdate = true;
  }, [kit, plate]);
}

/** Flat-shaded copy of a geometry, so faceted glass keeps hard edges. */
function facet(geo: THREE.BufferGeometry) {
  const g = geo.toNonIndexed();
  g.computeVertexNormals();
  geo.dispose();
  return g;
}

function useGeos<T extends Record<string, THREE.BufferGeometry>>(make: () => T, deps: unknown[]): T {
  // `deps` is the caller's list of what the geometry depends on, so it cannot be an array literal here
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  const geos = useMemo(make, deps);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  return geos;
}

/* ───────────────────────── the flacon: heavy rectangular glass (Signature) ───────────────────────── */

function Flacon({ spec, quality = "high", groupRef, ...group }: ShapeProps) {
  const high = quality === "high";
  const kit = useKit(spec, quality);
  const plate = usePlate(spec, 0.64 / 1.1, high);
  useLabel(kit, plate);
  const seg = high ? 6 : 3;
  const geo = useGeos(
    () => ({
      body: new RoundedBoxGeometry(1.0, 3.05, 0.64, seg, 0.09),
      liquid: new RoundedBoxGeometry(0.84, 2.7, 0.48, seg, 0.06),
      cap: new RoundedBoxGeometry(0.92, 1.22, 0.56, seg, 0.07),
      band: new RoundedBoxGeometry(0.95, 0.07, 0.59, 2, 0.02),
      collar: new THREE.CylinderGeometry(0.21, 0.21, 0.16, 48),
      flange: new THREE.CylinderGeometry(0.27, 0.27, 0.035, 48),
      plate: new THREE.PlaneGeometry(0.64, 1.1),
    }),
    [seg]
  );
  const o = -2.21;
  return (
    <group ref={groupRef} {...group}>
      <group position={[0, o, 0]}>
        <mesh geometry={geo.liquid} material={kit.liquid} position={[0, 1.55, 0]} />
        <mesh geometry={geo.body} material={kit.glass} position={[0, 1.525, 0]} renderOrder={2} />
        <mesh geometry={geo.plate} material={kit.label} position={[0, 1.55, 0.324]} />
        <mesh geometry={geo.flange} material={kit.brass} position={[0, 3.07, 0]} />
        <mesh geometry={geo.collar} material={kit.chrome} position={[0, 3.13, 0]} />
        <mesh geometry={geo.band} material={kit.chrome} position={[0, 3.23, 0]} />
        <mesh geometry={geo.cap} material={kit.trim} position={[0, 3.82, 0]} />
      </group>
    </group>
  );
}

/* ───────────────────────── the facet: octagonal glass with a crown (Luxury) ───────────────────────── */

function Facet({ spec, quality = "high", groupRef, ...group }: ShapeProps) {
  const high = quality === "high";
  const kit = useKit(spec, quality);
  const plate = usePlate(spec, 0.62 / 1.0, high);
  useLabel(kit, plate);
  const geo = useGeos(
    () => ({
      body: facet(new THREE.CylinderGeometry(0.58, 0.58, 3.1, 8, 1).rotateY(Math.PI / 8)),
      liquid: facet(new THREE.CylinderGeometry(0.5, 0.5, 2.75, 8, 1).rotateY(Math.PI / 8)),
      cap: facet(new THREE.CylinderGeometry(0.4, 0.53, 1.2, 8, 1).rotateY(Math.PI / 8)),
      crown: facet(new THREE.CylinderGeometry(0.3, 0.38, 0.1, 8, 1).rotateY(Math.PI / 8)),
      band: facet(new THREE.CylinderGeometry(0.545, 0.545, 0.06, 8, 1).rotateY(Math.PI / 8)),
      collar: facet(new THREE.CylinderGeometry(0.3, 0.33, 0.14, 8, 1).rotateY(Math.PI / 8)),
      plate: new THREE.PlaneGeometry(0.62, 1.0),
    }),
    []
  );
  const o = -2.27;
  const apothem = 0.58 * Math.cos(Math.PI / 8);
  return (
    <group ref={groupRef} {...group}>
      <group position={[0, o, 0]}>
        <mesh geometry={geo.liquid} material={kit.liquid} position={[0, 1.575, 0]} />
        <mesh geometry={geo.body} material={kit.glass} position={[0, 1.55, 0]} renderOrder={2} />
        <mesh geometry={geo.plate} material={kit.label} position={[0, 1.5, apothem + 0.004]} />
        <mesh geometry={geo.collar} material={kit.chrome} position={[0, 3.17, 0]} />
        <mesh geometry={geo.band} material={kit.chrome} position={[0, 3.26, 0]} />
        <mesh geometry={geo.cap} material={kit.trim} position={[0, 3.87, 0]} />
        <mesh geometry={geo.crown} material={kit.trim} position={[0, 4.52, 0]} />
      </group>
    </group>
  );
}

/* ───────────────────────── the column: tall cylinder (Eau de Toilette) ───────────────────────── */

const ARC = (100 * Math.PI) / 180;

function Column({ spec, quality = "high", groupRef, ...group }: ShapeProps) {
  const high = quality === "high";
  const kit = useKit(spec, quality);
  const aspect = (0.505 * ARC) / 1.3;
  const plate = usePlate(spec, aspect, high);
  useLabel(kit, plate);
  const seg = high ? 72 : 36;
  const geo = useGeos(
    () => ({
      body: new THREE.LatheGeometry(
        [[0, 0], [0.46, 0], [0.5, 0.05], [0.5, 3.18], [0.48, 3.27], [0.38, 3.36], [0.3, 3.4], [0, 3.4]].map(([r, y]) => new THREE.Vector2(r, y)),
        seg
      ),
      liquid: new THREE.CylinderGeometry(0.45, 0.45, 2.95, seg, 1),
      collar: new THREE.CylinderGeometry(0.33, 0.33, 0.1, seg, 1),
      cap: new THREE.LatheGeometry(
        [[0, 0], [0.44, 0], [0.44, 0.96], [0.42, 1.0], [0.36, 1.03], [0, 1.03]].map(([r, y]) => new THREE.Vector2(r, y)),
        seg
      ),
      disc: new THREE.CylinderGeometry(0.3, 0.3, 0.02, seg, 1),
      band: new THREE.CylinderGeometry(0.508, 0.508, 1.3, seg, 1, true, -ARC / 2, ARC),
    }),
    [seg]
  );
  const o = -2.27;
  return (
    <group ref={groupRef} {...group}>
      <group position={[0, o, 0]}>
        <mesh geometry={geo.liquid} material={kit.liquid} position={[0, 1.655, 0]} />
        <mesh geometry={geo.body} material={kit.glass} renderOrder={2} />
        <mesh geometry={geo.band} material={kit.label} position={[0, 1.55, 0]} />
        <mesh geometry={geo.collar} material={kit.chrome} position={[0, 3.45, 0]} />
        <mesh geometry={geo.cap} material={kit.trim} position={[0, 3.5, 0]} />
        <mesh geometry={geo.disc} material={kit.chrome} position={[0, 4.54, 0]} />
      </group>
    </group>
  );
}

/* ───────────────────────── sets: a standing carton with its bottles in front ───────────────────────── */

function SetModel({ spec, quality = "high", groupRef, ...group }: ShapeProps) {
  const lid = useRef<THREE.Group>(null);
  const items = spec.items ?? [];
  const n = items.length;
  const s = n <= 3 ? 0.62 : 0.47;
  const gap = s * 1.22;
  const floor = -2.25;
  return (
    <group ref={groupRef} {...group}>
      {/* the carton, standing, with its stencilled lid facing us */}
      <group position={[0, floor + 1.5, -0.55]} rotation={[0, Math.PI / 2, 0]} scale={0.84}>
        <group rotation={[0, 0, Math.PI / 2]}>
          <Box quality={quality} lidRef={lid} smallPrint={spec.concentration} />
        </group>
      </group>
      {items.map((it, i) => {
        const x = (i - (n - 1) / 2) * gap;
        return <Bottle key={`${it.name.join("")}${i}`} spec={it} quality={quality} position={[x, floor + (BOTTLE_HEIGHT * s) / 2, 0.55 - Math.abs(i - (n - 1) / 2) * 0.12]} rotation={[0, (i - (n - 1) / 2) * -0.14, 0]} scale={s} />;
      })}
    </group>
  );
}

/** Any BADDIE bottle: the roll-on vial, a flacon, a faceted luxury bottle, a column, or a set with its carton. */
export const Bottle = forwardRef<THREE.Group, BottleProps>(function Bottle(props, ref) {
  switch (props.spec.shape ?? "rollon") {
    case "flacon":
      return <Flacon {...props} groupRef={ref} />;
    case "facet":
      return <Facet {...props} groupRef={ref} />;
    case "column":
      return <Column {...props} groupRef={ref} />;
    case "set":
      return <SetModel {...props} groupRef={ref} />;
    default:
      return <Vial ref={ref} {...props} />;
  }
});
