"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import type { Quality } from "@/lib/quality";

/** The ivory of the storefront. 3D stages that fill a whole section use it as their own backdrop. */
export const STAGE_IVORY = "#f1ece1";

/**
 * Procedural photo studio. No HDR files are downloaded: the reflections the chrome, glass and lacquer pick up come from
 * a handful of light panels, laid out like a bright product-photography set: a big soft box overhead, two tall strips
 * either side (the white bands you see down a chrome cap), a warm kicker and a low bounce card. The room itself is a
 * mid warm grey, so chrome and glass keep their contrast against the ivory backdrop instead of washing out.
 */
export function StudioEnvironment({ quality, intensity = 1 }: { quality: Quality; intensity?: number }) {
  return (
    <Environment resolution={quality === "high" ? 512 : 256} frames={1} environmentIntensity={intensity}>
      <color attach="background" args={["#8a8379"]} />
      {/* big soft top box (neutral, so chrome reads silver) */}
      <Lightformer form="rect" intensity={3.4} color="#fffaf2" position={[0, 7, 1]} scale={[13, 6, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      {/* warm strip, camera left */}
      <Lightformer form="rect" intensity={3.2} color="#ffd9a8" position={[-7.5, 1.5, 1.5]} scale={[1.3, 9, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      {/* clean white strip, camera right */}
      <Lightformer form="rect" intensity={4.4} color="#ffffff" position={[7.5, 1, 2.5]} scale={[1.6, 9, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      {/* soft front fill */}
      <Lightformer form="rect" intensity={1.7} color="#f3f0ff" position={[-5, 2, 7]} scale={[4, 8, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      {/* a touch of the red flag behind the product */}
      <Lightformer form="circle" intensity={0.7} color="#ff5a60" position={[0, 1.5, -9]} scale={6} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      {/* low bounce, as if from a white table */}
      <Lightformer form="rect" intensity={1.5} color="#fff4e4" position={[0, -4.5, 3]} scale={[16, 6, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
      <Lightformer form="rect" intensity={1.1} color="#fff0dc" position={[0, 0.5, 9]} scale={[14, 4, 1]} onUpdate={(s) => s.lookAt(0, 0, 0)} />
    </Environment>
  );
}

/**
 * The only "floor" the light stage has: a soft contact shadow painted straight onto the ivory backdrop. A reflective or
 * lit plane would turn a different shade of ivory from the background and draw a horizon line through the set.
 */
export function SoftShadow({ y = 0.004, scale = 14, opacity = 0.42, color = "#2a1d10" }: { y?: number; scale?: number; opacity?: number; color?: string }) {
  return <ContactShadows position={[0, y, 0]} opacity={opacity} scale={scale} blur={2.8} far={4} resolution={512} color={color} />;
}
