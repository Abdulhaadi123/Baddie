"use client";

import { useRef } from "react";
import { LazyScene } from "@/components/three/LazyScene";
import { RED_FLAG_SPEC } from "@/components/three/vial-spec";

const load = () => import("@/components/three/scenes/HeroScene");

export function QaVial() {
  const progress = useRef(0);
  return (
    <div className="fixed inset-0 bg-[#090807]">
      <div className="warm-glow absolute inset-0" />
      <LazyScene className="absolute inset-0" load={load} sceneProps={{ spec: RED_FLAG_SPEC, progress }} fallback={<div className="h-full w-full" />} />
    </div>
  );
}
