"use client";

import { Component, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useQuality } from "@/hooks/useQuality";
import { useVisibility } from "@/hooks/useVisibility";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import type { Quality } from "@/lib/quality";
import { cn } from "@/lib/cn";

/** What every scene module receives from LazyScene. */
export interface SceneProps {
  quality: Exclude<Quality, "off">;
  /** on screen right now (the render loop should pause when false) */
  visible: boolean;
  /** user prefers reduced motion */
  reduced: boolean;
  /** call once the first frame is on screen so the poster can fade out */
  onReady: () => void;
}

class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface LazySceneProps<P extends object> {
  /** dynamic import of the scene module (its default export is the canvas component) */
  load: () => Promise<{ default: ComponentType<P & SceneProps> }>;
  /** extra props for the scene */
  sceneProps?: P;
  /** shown first, and for good on devices that cannot (or should not) run 3D */
  fallback: ReactNode;
  className?: string;
  /** how far ahead of the viewport to start loading */
  nearMargin?: string;
  /** hold the canvas back until this is true (e.g. an intro loader has finished) */
  enabled?: boolean;
  /** called once the 3D scene has its first frame, or with `false` if it is not going to run */
  onStatus?: (running: boolean) => void;
}

/**
 * Mounts a heavy 3D scene only when it is worth it: the device can afford it, the section is near the viewport, and the
 * three.js chunk has been fetched. The poster underneath stays until the first frame is ready, then fades out.
 */
export function LazyScene<P extends object>({
  load,
  sceneProps,
  fallback,
  className,
  nearMargin = "100%",
  enabled = true,
  onStatus,
}: LazySceneProps<P>) {
  const ref = useRef<HTMLDivElement>(null);
  const quality = useQuality();
  const reduced = useReducedMotion();
  const { near, visible } = useVisibility(ref, nearMargin);
  const [Scene, setScene] = useState<ComponentType<P & SceneProps> | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const wanted = enabled && near && quality !== "off" && !failed;

  useEffect(() => {
    if (!wanted || Scene) return;
    let alive = true;
    load()
      .then((m) => alive && setScene(() => m.default))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [wanted, Scene, load]);

  // leaving the neighbourhood releases the GPU context
  useEffect(() => {
    if (!near) setReady(false);
  }, [near]);

  useEffect(() => {
    onStatus?.(ready);
  }, [ready, onStatus]);

  const showCanvas = wanted && Scene;
  return (
    <div ref={ref} className={className}>
      <div className={cn("absolute inset-0 transition-opacity duration-700", ready ? "opacity-0" : "opacity-100")} aria-hidden={ready}>
        {fallback}
      </div>
      {showCanvas && (
        <div className={cn("absolute inset-0 transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")}>
          <SceneBoundary onError={() => setFailed(true)}>
            <Suspense fallback={null}>
              <Scene {...(sceneProps as P)} quality={quality as Exclude<Quality, "off">} visible={visible} reduced={reduced} onReady={() => setReady(true)} />
            </Suspense>
          </SceneBoundary>
        </div>
      )}
    </div>
  );
}
