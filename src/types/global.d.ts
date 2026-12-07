export {};

declare global {
  interface Window {
    /** set once the client shell has mounted; used by the reveal fail-safe */
    __bdReady?: boolean;
  }
}
