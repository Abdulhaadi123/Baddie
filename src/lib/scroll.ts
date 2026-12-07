import type Lenis from "lenis";

/**
 * Module-level handle on the Lenis instance so any component can scroll,
 * lock or unlock the page without prop-drilling.
 */
let instance: Lenis | null = null;

export function setLenis(next: Lenis | null): void {
  instance = next;
}

export function getLenis(): Lenis | null {
  return instance;
}

export function scrollToTarget(
  target: number | string | HTMLElement,
  options: { offset?: number; duration?: number; immediate?: boolean } = {}
): void {
  if (typeof window === "undefined") return;
  if (instance) {
    instance.scrollTo(target, {
      offset: options.offset ?? 0,
      duration: options.duration ?? 1.4,
      immediate: options.immediate ?? false,
    });
    return;
  }
  if (typeof target === "number") {
    window.scrollTo({ top: target, behavior: "smooth" });
    return;
  }
  const el =
    typeof target === "string"
      ? (document.querySelector(target) as HTMLElement | null)
      : target;
  if (el) {
    const y = el.getBoundingClientRect().top + window.scrollY + (options.offset ?? 0);
    window.scrollTo({ top: y, behavior: "smooth" });
  }
}

let lockCount = 0;

export function lockScroll(): void {
  lockCount += 1;
  instance?.stop();
  document.documentElement.classList.add("scroll-locked");
  document.body.style.overflow = "hidden";
}

export function unlockScroll(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    instance?.start();
    document.documentElement.classList.remove("scroll-locked");
    document.body.style.overflow = "";
  }
}
