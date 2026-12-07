"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { usePerfStore } from "@/lib/quality";
import { StudioEnvironment } from "../Studio";
import { Bottle } from "../Bottle";
import { VIAL_HEIGHT } from "../Vial";
import type { SceneProps } from "../LazyScene";
import type { VialSpec } from "../vial-spec";

interface Props {
  spec: VialSpec;
  /** 0..1 scroll progress through the hero (written by ScrollTrigger), read every frame */
  progress?: { current: number };
  /** how much of the stage's height (0..1, from the top) the headline and buttons take up; measured by the page */
  copy?: { current: number };
}

function Rig({ spec, progress, copy, quality, reduced, onReady }: Props & Pick<SceneProps, "quality" | "reduced" | "onReady">) {
  const vial = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const state = useRef({ x: 0, y: 0, frames: 0, ready: false });
  const { viewport } = useThree();
  useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useFrame((s, dt) => {
    const g = vial.current;
    if (!g) return;
    const t = s.clock.elapsedTime;
    const p = progress?.current ?? 0;
    const wide = viewport.width / viewport.height > 1.25;
    // On a wide stage the copy sits beside the bottle. On a tall one (tablet, phone) the copy owns the top, so the
    // bottle is sized to, and centred in, the space left underneath it, then drifts up to centre as the copy fades.
    const copyFrac = wide ? 0 : THREE.MathUtils.clamp(copy?.current ?? 0.5, 0.2, 0.72);
    const room = 1 - copyFrac;
    const fit = wide
      ? Math.min(0.8, (viewport.height * 0.62) / VIAL_HEIGHT)
      : Math.min(0.8, (viewport.height * room * 0.84) / VIAL_HEIGHT);
    const scale = fit * (1 + p * 0.42);
    // (on tall screens the bottle holds its place until the copy has mostly faded, then rises to centre stage)
    const restY = wide ? -viewport.height * 0.045 : -(viewport.height * copyFrac * 0.5) * (1 - THREE.MathUtils.smoothstep(p, 0.3, 0.62));
    const rise = wide ? p : THREE.MathUtils.smoothstep(p, 0.25, 1);

    const targetX = reduced ? 0 : pointer.current.x * 0.32;
    const targetY = reduced ? 0 : pointer.current.y * 0.16;
    state.current.x = THREE.MathUtils.damp(state.current.x, targetX, 3.2, dt);
    state.current.y = THREE.MathUtils.damp(state.current.y, targetY, 3.2, dt);

    const sway = reduced ? 0 : Math.sin(t * 0.5) * 0.42;
    g.rotation.y = sway + state.current.x + p * Math.PI * 1.6;
    g.rotation.x = state.current.y * 0.6;
    g.rotation.z = -0.1 + p * 0.25;
    g.position.x = THREE.MathUtils.damp(g.position.x, wide ? viewport.width * 0.17 : 0, 2.5, dt);
    g.position.y = (reduced ? 0 : Math.sin(t * 0.8) * 0.08) + rise * viewport.height * 0.08 + restY;
    g.scale.setScalar(scale);

    if (!state.current.ready && ++state.current.frames > 4) {
      state.current.ready = true;
      onReady();
    }
  });

  return (
    <>
      <Bottle ref={vial} spec={spec} quality={quality} />
    </>
  );
}

export default function HeroScene({ spec, progress, copy, quality, visible, reduced, onReady }: Props & SceneProps) {
  return (
    <Canvas
      dpr={[1, quality === "high" ? 1.75 : 1.3]}
      camera={{ position: [0, 0, 9.5], fov: 28, near: 0.5, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      frameloop={visible ? "always" : "never"}
      style={{ touchAction: "pan-y" }}
    >
      {quality === "high" && <PerformanceMonitor onDecline={() => usePerfStore.getState().downgrade()} flipflops={2} />}
      <StudioEnvironment quality={quality} />
      <ambientLight intensity={0.4} />
      <spotLight position={[-4, 6, 4]} angle={0.6} penumbra={1} intensity={50} color="#fff1dc" />
      <spotLight position={[4, 3, -4]} angle={0.6} penumbra={1} intensity={28} color="#ffd7b0" />
      <Rig spec={spec} progress={progress} copy={copy} quality={quality} reduced={reduced} onReady={onReady} />
    </Canvas>
  );
}
