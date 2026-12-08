"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Bottle } from "@/components/three/Bottle";
import { SoftShadow, StudioEnvironment } from "@/components/three/Studio";
import type { VialSpec } from "@/components/three/vial-spec";

declare global {
  interface Window {
    __renderReady?: boolean;
  }
}

/** Where the product stands in the frame (world units; the frame is about 3.55 wide and 4.74 tall). */
const FRAME = { baseY: -1.62, maxH: 3.5, maxW: 3.0 };

/**
 * Measures the product once it has mounted, scales it to fit the frame, stands it on the floor line and drops a soft
 * contact shadow under it. Everything is sized from the real bounding box, so a roll-on, a flacon and a gift carton
 * all end up the same visual weight.
 */
function Stage({ spec }: { spec: VialSpec }) {
  const item = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Group>(null);
  const frames = useRef(0);
  const fitted = useRef(false);
  const isSet = spec.shape === "set";

  useFrame(() => {
    const g = item.current;
    if (!g) return;
    frames.current++;
    if (!fitted.current && frames.current === 6) {
      g.scale.setScalar(1);
      g.position.set(0, 0, 0);
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g);
      const size = box.getSize(new THREE.Vector3());
      const k = Math.min(FRAME.maxH / size.y, FRAME.maxW / Math.max(size.x, size.z));
      g.scale.setScalar(k);
      g.updateMatrixWorld(true);
      const fit = new THREE.Box3().setFromObject(g);
      const centreX = (fit.min.x + fit.max.x) / 2;
      g.position.set(-centreX, FRAME.baseY - fit.min.y, 0);
      if (shadow.current) shadow.current.position.y = FRAME.baseY - 0.004;
      fitted.current = true;
    }
    if (frames.current === 40) window.__renderReady = true;
  });

  return (
    <>
      <group ref={item}>
        <Bottle spec={spec} quality="high" rotation={[0, isSet ? -0.26 : -0.38, 0]} />
      </group>
      <group ref={shadow} position={[0, FRAME.baseY - 0.004, 0]}>
        <SoftShadow y={0} scale={7} opacity={0.5} />
      </group>
    </>
  );
}

/**
 * One product, one pose, on a flat wash of its own colour: the source for the studio images in migration/images/products (uploaded to the picture storage by `npm run migrate`).
 * The background is exactly the product's `wash` colour, so the picture melts into its tile on the site. Scripted by
 * scripts/render-products.py (see docs/ARCHITECTURE.md). Not part of the shop.
 */
export function RenderStage({ spec, wash }: { spec: VialSpec; wash: string }) {
  return (
    <>
      <style>{`html,body{background:${wash}!important;margin:0}.grain{display:none!important}`}</style>
      <div style={{ width: 600, height: 800, position: "fixed", left: 0, top: 0 }}>
        <Canvas
          id="render-canvas"
          dpr={1.5}
          camera={{ position: [0, 0, 9.5], fov: 28, near: 0.5, far: 40 }}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        >
          <color attach="background" args={[wash]} />
          <StudioEnvironment quality="high" />
          <ambientLight intensity={0.35} />
          <spotLight position={[-4, 6, 4]} angle={0.6} penumbra={1} intensity={55} color="#fff1dc" />
          <spotLight position={[4, 3, -4]} angle={0.6} penumbra={1} intensity={30} color="#ffd7b0" />
          <Stage spec={spec} />
        </Canvas>
      </div>
    </>
  );
}
