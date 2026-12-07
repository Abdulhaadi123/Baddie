"use client";

import { useSyncExternalStore } from "react";
import { getQuality, subscribeQuality, type Quality } from "@/lib/quality";

/**
 * The 3D quality tier for this device. "off" on the server and during hydration, so the first paint always shows the
 * picture fallback and the canvas takes over once it is known to be affordable. Re-evaluates when a running scene
 * reports a slow GPU.
 */
export function useQuality(): Quality {
  return useSyncExternalStore(subscribeQuality, getQuality, () => "off" as Quality);
}
