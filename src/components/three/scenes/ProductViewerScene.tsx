"use client";

import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { usePerfStore } from "@/lib/quality";
import { Bottle } from "../Bottle";
import { SoftShadow, StudioEnvironment } from "../Studio";
import type { SceneProps } from "../LazyScene";
import type { VialSpec } from "../vial-spec";

/** What the page's buttons and the canvas share. A plain object, so turning the model never re-renders React. */
export interface ViewerState {
  /** 1 .. ZOOM_MAX */
  zoom: number;
  /** extra turn from the visitor (radians) */
  spin: number;
  tilt: number;
  /** bumped by the reset button */
  resetTick: number;
  /** the visitor is touching it right now (pauses the slow turn) */
  active: boolean;
}
export const VIEWER_ZOOM_MAX = 2.2;
export const makeViewerState = (): ViewerState => ({ zoom: 1, spin: 0, tilt: 0, resetTick: 0, active: false });

interface Props {
  spec: VialSpec;
  /** the product's pale wash: the canvas paints exactly this, so the model melts into its frame */
  wash: string;
  /** 0 (smallest size) .. 1 (largest): the model is drawn a little smaller for the small sizes */
  sizeT?: number;
  state: { current: ViewerState };
}

const clamp = THREE.MathUtils.clamp;

function Stage({ spec, sizeT = 1, state, quality, reduced, onReady }: Omit<Props, "wash"> & Pick<SceneProps, "quality" | "reduced" | "onReady">) {
  const { viewport, camera, gl } = useThree();
  const rig = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Group>(null);
  const S = useRef({ fitted: false, frames: 0, fitK: 1, baseY: 0, fitY: 0, spin: 0, vel: 0, idle: 0, quiet: 0, seen: 0, size: sizeT, ready: false });
  const isSet = spec.shape === "set";

  // drag to turn, wheel (with Ctrl / ⌘) and pinch to zoom, double-click to reset
  useEffect(() => {
    const el = gl.domElement;
    const pts = new Map<number, { x: number; y: number }>();
    let lastDist = 0;
    const st = state;
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      st.current.active = true;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        lastDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      if (pts.size === 1) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        st.current.spin += dx * 0.011;
        st.current.tilt = clamp(st.current.tilt + dy * 0.004, -0.45, 0.45);
        S.current.vel = dx * 0.011;
      } else if (pts.size === 2) {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [p1, p2] = [...pts.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (lastDist > 0) st.current.zoom = clamp(st.current.zoom * (d / lastDist), 1, VIEWER_ZOOM_MAX);
        lastDist = d;
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      lastDist = 0;
      if (!pts.size) {
        st.current.active = false;
        S.current.quiet = 0;
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return; // a plain scroll belongs to the page
      e.preventDefault();
      st.current.zoom = clamp(st.current.zoom * Math.exp(-e.deltaY * 0.01), 1, VIEWER_ZOOM_MAX);
    };
    const dbl = () => {
      st.current.zoom = 1;
      st.current.tilt = 0;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dblclick", dbl);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dblclick", dbl);
    };
  }, [gl, state]);

  useEffect(() => {
    S.current.size = sizeT;
  }, [sizeT]);

  useFrame((s, dtRaw) => {
    const g = rig.current;
    const spinG = turn.current;
    if (!g || !spinG) return;
    const dt = Math.min(dtRaw, 0.05);
    const A = S.current;
    A.frames++;

    // measure once the model has mounted: scale it to the frame, stand it on the floor line
    if (!A.fitted && A.frames === 6) {
      g.scale.setScalar(1);
      g.position.set(0, 0, 0);
      spinG.rotation.set(0, isSet ? -0.26 : -0.38, 0);
      g.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
      const maxH = viewport.height * 0.7;
      const maxW = viewport.width * 0.62;
      A.fitK = Math.min(maxH / size.y, maxW / Math.max(size.x, size.z));
      A.baseY = -viewport.height * 0.36;
      g.scale.setScalar(A.fitK);
      g.updateMatrixWorld(true);
      const fit = new THREE.Box3().setFromObject(g);
      A.fitY = A.baseY - fit.min.y;
      A.fitted = true;
    }
    if (!A.fitted) return;

    // a reset from the button
    if (A.seen !== state.current.resetTick) {
      A.seen = state.current.resetTick;
      state.current.zoom = 1;
      state.current.tilt = 0;
      state.current.spin = 0;
    }

    const sizeK = isSet ? 1 : THREE.MathUtils.lerp(0.8, 1, A.size);
    const k = THREE.MathUtils.damp(g.scale.x, A.fitK * sizeK, 5, dt);
    g.scale.setScalar(k);
    g.position.set(0, THREE.MathUtils.damp(g.position.y, A.fitY * (k / A.fitK), 6, dt), 0);
    if (shadow.current) shadow.current.position.y = A.baseY - 0.004;

    // turning: the visitor's drag, its momentum, then a slow turn once they let go
    const v = state.current;
    if (!v.active) {
      A.quiet += dt;
      A.vel *= Math.pow(0.04, dt);
      v.spin += A.vel;
      if (!reduced && A.quiet > 2.2) A.idle += dt * 0.32;
    }
    spinG.rotation.y = (isSet ? -0.26 : -0.38) + v.spin + A.idle;
    spinG.rotation.x = v.tilt;

    camera.position.z = THREE.MathUtils.damp(camera.position.z, 9.5 / v.zoom, 6, dt);
    camera.lookAt(0, 0, 0);

    if (!A.ready && A.frames > 8) {
      A.ready = true;
      onReady();
    }
  });

  return (
    <>
      <group ref={rig}>
        <group ref={turn}>
          <Bottle spec={spec} quality={quality} />
        </group>
      </group>
      <group ref={shadow}>
        <SoftShadow y={0} scale={7} opacity={0.5} />
      </group>
    </>
  );
}

export default function ProductViewerScene({ spec, wash, sizeT, state, quality, visible, reduced, onReady }: Props & SceneProps) {
  return (
    <Canvas
      dpr={[1, quality === "high" ? 1.75 : 1.25]}
      camera={{ position: [0, 0, 9.5], fov: 28, near: 0.5, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      frameloop={visible ? "always" : "never"}
      style={{ touchAction: "pan-y", cursor: "grab" }}
    >
      {quality === "high" && <PerformanceMonitor onDecline={() => usePerfStore.getState().downgrade()} flipflops={2} />}
      <color attach="background" args={[wash]} />
      <StudioEnvironment quality={quality} />
      <ambientLight intensity={0.35} />
      <spotLight position={[-4, 6, 4]} angle={0.6} penumbra={1} intensity={55} color="#fff1dc" />
      <spotLight position={[4, 3, -4]} angle={0.6} penumbra={1} intensity={30} color="#ffd7b0" />
      <Stage spec={spec} sizeT={sizeT} state={state} quality={quality} reduced={reduced} onReady={onReady} />
    </Canvas>
  );
}
