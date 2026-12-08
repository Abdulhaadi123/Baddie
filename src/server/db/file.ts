import "server-only";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { StateDatabase, type State } from "./core";

const FORMAT_VERSION = 1;
const LOCK_STALE_MS = 30_000;
const LOCK_WAIT_MS = 10_000;
const FRESHNESS_CHECK_MS = 40;

/**
 * Development database: the whole shop in one JSON file (default `.data/db.json`, which is git-ignored).
 *
 *  - Writes are atomic: the new file is written next to the old one, flushed to disk, then renamed over it, so a crash
 *    cannot leave a half-written database.
 *  - Writes are serialised across processes with a lock directory, and every reader notices when another process (the
 *    `admin:create` command, a second server) changed the file, so two processes never overwrite each other.
 *  - It is meant for one machine. For production use a hosted database adapter (see docs/ARCHITECTURE.md).
 */
export class FileDatabase extends StateDatabase {
  readonly driver = "file";
  private lastMtime = 0;
  private lastCheck = 0;
  private readonly lockDir: string;

  constructor(private readonly file: string) {
    super();
    this.lockDir = `${file}.lock`;
    mkdirSync(path.dirname(file), { recursive: true });
    this.state = this.readSync();
  }

  private readSync(): State {
    try {
      const text = readFileSync(this.file, "utf8");
      this.lastMtime = statSync(this.file).mtimeMs;
      const parsed = JSON.parse(text) as { version?: number; collections?: State };
      if (parsed.version !== FORMAT_VERSION || typeof parsed.collections !== "object" || !parsed.collections) {
        throw new Error(`unrecognised database format (version ${String(parsed.version)})`);
      }
      return parsed.collections;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      // Never start from an empty database over a file we could not read: that would overwrite the shop's data.
      throw new Error(`The database file ${this.file} could not be read: ${(error as Error).message}`);
    }
  }

  private async reloadIfChanged(force = false) {
    const now = Date.now();
    if (!force && now - this.lastCheck < FRESHNESS_CHECK_MS) return;
    this.lastCheck = now;
    try {
      const { mtimeMs } = await stat(this.file);
      if (mtimeMs !== this.lastMtime) this.state = this.readSync();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      if (this.lastMtime !== 0) {
        // the file was deleted while we were running: start empty rather than serving ghosts
        this.state = {};
        this.lastMtime = 0;
      }
    }
  }

  protected override async beforeRead() {
    await this.reloadIfChanged();
  }

  protected override async beforeWrite() {
    const started = Date.now();
    for (;;) {
      try {
        await mkdir(this.lockDir);
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        const age = await stat(this.lockDir).then((s) => Date.now() - s.mtimeMs, () => 0);
        if (age > LOCK_STALE_MS) {
          await rm(this.lockDir, { recursive: true, force: true });
          continue;
        }
        if (Date.now() - started > LOCK_WAIT_MS) throw new Error("The database is locked by another process.");
        await new Promise((r) => setTimeout(r, 15));
      }
    }
    await this.reloadIfChanged(true);
    return async () => {
      await rm(this.lockDir, { recursive: true, force: true });
    };
  }

  protected override async persist() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    const handle = await open(tmp, "w", 0o600);
    try {
      await handle.writeFile(JSON.stringify({ version: FORMAT_VERSION, collections: this.state }));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tmp, this.file);
    this.lastMtime = (await stat(this.file)).mtimeMs;
  }
}
