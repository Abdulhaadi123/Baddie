"use client";

import { create } from "zustand";

/**
 * 3D quality tiers.
 *  - "off":  no WebGL, 2G or other hard limits. Pictures are shown instead of canvases.
 *  - "low":  phones, tablets, small or battery-saving devices. One light pass, no glass refraction, no reflector floor.
 *  - "high": desktops and laptops. Full materials, reflections and particles.
 *
 * A visitor (or a QA run) can force a tier with `?gfx=off|low|high`; it is remembered for the session.
 */
export type Quality = "off" | "low" | "high";

const KEY = "baddie-quality";

interface Nav extends Navigator {
  connection?: { saveData?: boolean; effectiveType?: string };
  deviceMemory?: number;
}

let cached: Quality | null = null;
/** true when the tier was forced with ?gfx=… (QA runs and demos): never auto-downgraded */
let locked = false;

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function detectQuality(): Quality {
  if (cached) return cached;
  const forced = readForced();
  if (forced) {
    locked = true;
    return (cached = forced);
  }
  const n = navigator as Nav;
  if (!hasWebGL()) return (cached = "off");
  if (/(^|-)2g$/.test(n.connection?.effectiveType ?? "")) return (cached = "off");
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const weak = (n.deviceMemory ?? 8) <= 2 || (n.hardwareConcurrency ?? 8) <= 2 || !!n.connection?.saveData;
  return (cached = coarse || small || weak ? "low" : "high");
}

function readForced(): Quality | null {
  try {
    const q = new URLSearchParams(window.location.search).get("gfx");
    if (q === "off" || q === "low" || q === "high") {
      sessionStorage.setItem(KEY, q);
      return q;
    }
    const s = sessionStorage.getItem(KEY);
    if (s === "off" || s === "low" || s === "high") return s;
  } catch {
    /* storage can be blocked */
  }
  return null;
}

/** Runtime downgrades (a slow GPU is detected while a scene runs). Shared by every canvas on the page. */
interface PerfState {
  downgraded: boolean;
  downgrade: () => void;
}
export const usePerfStore = create<PerfState>((set) => ({
  downgraded: false,
  downgrade: () => set({ downgraded: true }),
}));

export function getQuality(): Quality {
  const base = detectQuality();
  if (base === "high" && !locked && usePerfStore.getState().downgraded) return "low";
  return base;
}

export const subscribeQuality = (cb: () => void) => usePerfStore.subscribe(cb);
