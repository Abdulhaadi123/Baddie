import "server-only";
import { StateDatabase, type State } from "./core";

/** Keeps everything in memory. Used by the tests, and while `next build` collects page data. Nothing survives a restart. */
export class MemoryDatabase extends StateDatabase {
  readonly driver = "memory";

  constructor(initial: State = {}) {
    super();
    this.state = structuredClone(initial);
  }
}
