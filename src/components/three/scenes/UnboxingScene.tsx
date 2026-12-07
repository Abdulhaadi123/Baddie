"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { usePerfStore } from "@/lib/quality";
import { Box, LID_OPEN_ANGLE } from "../Box";
import { SoftShadow, STAGE_IVORY, StudioEnvironment } from "../Studio";
import { Bottle } from "../Bottle";
import { createGlowTexture } from "../textures";
import type { SceneProps } from "../LazyScene";
import { ZOOM_MAX, type UnboxAnim } from "../unbox-state";
import type { VialSpec } from "../vial-spec";

interface Props {
  spec: VialSpec;
  anim: { current: UnboxAnim };
  /** 0..4: which scene of the film is playing */
  stage: number;
  /** the visitor clicked or tapped the box */
  onBoxActivate: () => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** camera shots: [position, look-at] */
const SHOTS: [THREE.Vector3, THREE.Vector3][] = [
  [V(-2.4, 3.6, 15), V(0, 0.3, 0)], // 0 far away
  [V(-0.9, 3.5, 8.6), V(0, 0.3, 0)], // 1 arrived at the box (high enough to read the lid)
  [V(0.4, 5.2, 6.4), V(0, 0.4, -0.15)], // 2 looking into the open box
  [V(0, 2.1, 11), V(0, 1.75, 0)], // 3 the reveal
  [V(0, 2.2, 10.6), V(0, 1.8, 0)], // 4 inspect
];
/** In the wide layout the set sits right of the headline for the box scenes, then slides left of the details panel. */
const SET_X_BOX = 1.2;
const SET_X_PANEL = -1.15;
const TAN_HALF = Math.tan(THREE.MathUtils.degToRad(15)); // the camera's fov is 30°
/** Share of the screen height the standing vial may take: beside the details panel, or above the phone sheet. */
const VIAL_FRAC_SIDE = 0.66;
const VIAL_FRAC_SHEET = 0.38;
/** Where the vial's centre sits on a phone while the sheet is open (fraction of the height from the top). */
const VIAL_CENTER_SHEET = 0.35;

const smooth = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function Rig({ spec, anim, stage, onBoxActivate, quality, reduced, onReady }: Props & Pick<SceneProps, "quality" | "reduced" | "onReady">) {
  const { camera, gl, size } = useThree();
  const stageG = useRef<THREE.Group>(null);
  const boxG = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const vial = useRef<THREE.Group>(null);
  const boxLight = useRef<THREE.PointLight>(null);
  const spot = useRef<THREE.SpotLight>(null);
  const sparks = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const st = useRef({ hover: 0, hovering: false, idle: 0, pointerX: 0, pointerY: 0, camX: 0, camY: 0, frames: 0, ready: false, vel: 0, dragging: false });
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const look = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const glow = useMemo(() => createGlowTexture("rgba(255,206,150,0.95)", "rgba(255,206,150,0)"), []);
  useEffect(() => () => glow.dispose(), [glow]);

  // pointer parallax + drag to turn the vial + pinch / ctrl-wheel to zoom (only while inspecting)
  useEffect(() => {
    const el = gl.domElement;
    const pts = new Map<number, { x: number; y: number }>();
    let lastDist = 0;
    const inspecting = () => stageRef.current >= 3;
    const move = (e: PointerEvent) => {
      st.current.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      st.current.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const down = (e: PointerEvent) => {
      if (!inspecting()) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      st.current.dragging = true;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        lastDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const drag = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev || !inspecting()) return;
      const a = anim.current;
      if (pts.size === 1) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        a.spin += dx * 0.009;
        a.tilt = THREE.MathUtils.clamp(a.tilt + dy * 0.004, -0.5, 0.5);
        st.current.vel = dx * 0.009;
      } else if (pts.size === 2) {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [p1, p2] = [...pts.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (lastDist > 0) a.zoom = THREE.MathUtils.clamp(a.zoom * (d / lastDist), 1, ZOOM_MAX);
        lastDist = d;
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (!pts.size) st.current.dragging = false;
      lastDist = 0;
    };
    const wheel = (e: WheelEvent) => {
      if (!inspecting() || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      anim.current.zoom = THREE.MathUtils.clamp(anim.current.zoom * Math.exp(-e.deltaY * 0.01), 1, ZOOM_MAX);
    };
    const dbl = () => {
      if (!inspecting()) return;
      anim.current.zoom = 1;
      anim.current.tilt = 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", drag);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dblclick", dbl);
    return () => {
      window.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", drag);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dblclick", dbl);
    };
  }, [gl, anim]);

  useFrame((s, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const a = anim.current;
    const t = s.clock.elapsedTime;
    const S = st.current;
    const aspect = size.width / size.height;
    const wide = aspect > 1.15; // headline on the left, the set on the right
    const side = size.width >= 768; // the details panel is a column on the right (CSS md:), else a sheet at the bottom

    // ---- camera: interpolate between shots, add a little pointer parallax ----
    const shot = THREE.MathUtils.clamp(a.shot, 0, SHOTS.length - 1);
    const i = Math.min(SHOTS.length - 2, Math.floor(shot));
    const f = smooth(shot - i);
    pos.lerpVectors(SHOTS[i][0], SHOTS[i + 1][0], f);
    look.lerpVectors(SHOTS[i][1], SHOTS[i + 1][1], f);
    // keep the whole carton across the width on narrow screens, and the standing vial clear of the sheet or panel
    {
      const d0 = pos.distanceTo(look);
      const boxK = Math.max(1, (1.12 * 2.05) / (TAN_HALF * aspect) / d0);
      const vialK = Math.max(1, (3.9 / (side ? VIAL_FRAC_SIDE : VIAL_FRAC_SHEET)) / (2 * TAN_HALF) / d0);
      const k = THREE.MathUtils.lerp(boxK, vialK, smooth(clamp01(shot - 2)));
      pos.sub(look).multiplyScalar(k).add(look);
    }
    // zoom (inspect): move toward the look-at point
    const z = 1 + (a.zoom - 1) * smooth(clamp01(shot - 3));
    pos.sub(look).divideScalar(z).add(look);
    S.camX = THREE.MathUtils.damp(S.camX, reduced ? 0 : S.pointerX * 0.45, 3, dt);
    S.camY = THREE.MathUtils.damp(S.camY, reduced ? 0 : S.pointerY * 0.22, 3, dt);
    camera.position.set(pos.x + S.camX, pos.y - S.camY, pos.z);
    camera.lookAt(look.x + S.camX * 0.4, look.y, look.z);

    // ---- set dressing slides aside for the details panel ----
    const g = stageG.current;
    if (g) {
      const sh = smooth(a.shift);
      const viewH = 2 * TAN_HALF * pos.distanceTo(look);
      g.position.x = THREE.MathUtils.damp(g.position.x, THREE.MathUtils.lerp(wide ? SET_X_BOX : 0, side ? SET_X_PANEL : 0, sh), 4, dt);
      g.position.y = THREE.MathUtils.damp(g.position.y, side ? 0 : (0.5 - VIAL_CENTER_SHEET) * viewH * sh, 4, dt);
    }

    // ---- the box ----
    const b = boxG.current;
    if (b) {
      const drop = easeInOut(a.drop);
      const idle = reduced ? 0 : Math.sin(t * 0.35) * 0.18;
      const open = smooth(a.lid);
      const targetRy = -0.32 + idle * (1 - open) + S.pointerX * 0.12 * (1 - open);
      b.rotation.y = THREE.MathUtils.damp(b.rotation.y, targetRy + drop * 0.5, 3, dt);
      b.position.set(0, -drop * 0.55, -drop * 1.7);
      b.scale.setScalar(1 - drop * 0.1);
    }
    if (lid.current) {
      S.hover = THREE.MathUtils.damp(S.hover, S.hovering && stageRef.current === 0 && !reduced ? 1 : 0, 6, dt);
      lid.current.rotation.x = -(easeInOut(a.lid) * LID_OPEN_ANGLE) - S.hover * 0.09 * (1 - a.lid);
    }

    // ---- the vial: lies in the tray, then rises, turns upright and comes forward ----
    const v = vial.current;
    if (v) {
      const e = easeInOut(a.lift);
      v.visible = a.lid > 0.02;
      S.idle += reduced || S.dragging ? 0 : dt * 0.38;
      if (!S.dragging) {
        a.spin += S.vel;
        S.vel *= Math.pow(0.04, dt);
      }
      v.position.set(0, THREE.MathUtils.lerp(0.5, 1.95, e) + Math.sin(Math.PI * e) * 0.55, THREE.MathUtils.lerp(0, 0.7, e));
      const standing = e > 0.999;
      v.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, 0, e) + (standing ? -0.06 : 0);
      v.rotation.x = standing ? a.tilt : 0;
      v.rotation.y = e * Math.PI * 1.5 + (standing ? S.idle + a.spin : 0);
      v.scale.setScalar(THREE.MathUtils.lerp(0.56, 0.72, e));
      if (halo.current) {
        halo.current.position.set(v.position.x, v.position.y, v.position.z - 1.6);
        (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * smooth(a.lift);
      }
    }

    // ---- light ----
    if (boxLight.current) boxLight.current.intensity = 11 * smooth(a.lid) * (1 - 0.75 * smooth(a.lift));
    if (spot.current) spot.current.intensity = 22 + 40 * a.light;
    if (sparks.current) {
      const k = smooth(a.lid) * (1 - 0.6 * smooth(a.lift));
      sparks.current.visible = k > 0.02;
      sparks.current.scale.setScalar(Math.max(0.001, k));
    }

    if (!S.ready && ++S.frames > 4) {
      S.ready = true;
      onReady();
    }
  });

  return (
    <>
      <group ref={stageG}>
        <group
          ref={boxG}
          onPointerOver={(e) => {
            if (stageRef.current !== 0) return;
            e.stopPropagation();
            st.current.hovering = true;
            gl.domElement.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            st.current.hovering = false;
            gl.domElement.style.cursor = "";
          }}
          onClick={(e) => {
            if (stageRef.current !== 0) return;
            e.stopPropagation();
            onBoxActivate();
          }}
        >
          <Box lidRef={lid} quality={quality} smallPrint={`${spec.name.join(" ")} · ${spec.concentration}`} />
          <pointLight ref={boxLight} position={[0, 0.75, 0.1]} color="#ff8a3c" distance={5} decay={1.6} intensity={0} />
        </group>
        <Bottle ref={vial} spec={spec} quality={quality} />
        <SoftShadow scale={12} opacity={0.42} />
        <group ref={sparks} position={[0, 0.8, 0]}>
          <Sparkles count={quality === "high" ? 36 : 14} scale={[3.2, 2.6, 1.6]} size={3.4} speed={reduced ? 0 : 0.35} opacity={0.9} color="#c8913a" />
        </group>
      </group>

      <mesh ref={halo} position={[0, 2, -1.6]}>
        <planeGeometry args={[7, 7]} />
        <meshBasicMaterial map={glow} transparent opacity={0} depthWrite={false} />
      </mesh>

      <spotLight ref={spot} position={[-4.5, 7, 4]} angle={0.6} penumbra={1} intensity={30} color="#fff0da" />
      <spotLight position={[5, 4, -3]} angle={0.7} penumbra={1} intensity={22} color="#ffe2c2" />
      <pointLight position={[4.5, 1.2, -4.5]} intensity={2} distance={14} color="#e0242c" />
    </>
  );
}

export default function UnboxingScene({ spec, anim, stage, onBoxActivate, quality, visible, reduced, onReady }: Props & SceneProps) {
  return (
    <Canvas
      dpr={[1, quality === "high" ? 1.75 : 1.25]}
      camera={{ position: [-2.6, 2.7, 14], fov: 30, near: 0.5, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      frameloop={visible ? "always" : "never"}
      style={{ touchAction: "pan-y" }}
    >
      {quality === "high" && <PerformanceMonitor onDecline={() => usePerfStore.getState().downgrade()} flipflops={2} />}
      <color attach="background" args={[STAGE_IVORY]} />
      <fog attach="fog" args={[STAGE_IVORY, 18, 40]} />
      <StudioEnvironment quality={quality} />
      <ambientLight intensity={0.5} />
      <Rig spec={spec} anim={anim} stage={stage} onBoxActivate={onBoxActivate} quality={quality} reduced={reduced} onReady={onReady} />
    </Canvas>
  );
}
