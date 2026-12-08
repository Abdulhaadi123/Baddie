import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CloudinaryStorage, readCloudinaryConfig, type Env } from "./cloudinary";
import { contentTypeOf, isSafeKey, type MediaStorage } from "./types";

/**
 * The storage drivers and the function that picks one (`createStorage`, driven by STORAGE_DRIVER). The interface they all
 * implement, `MediaStorage`, lives in `types.ts`; Cloudinary is in `cloudinary.ts`.
 */
export { isSafeKey, type MediaStorage };

export class LocalStorage implements MediaStorage {
  readonly driver = "local";
  readonly publicBase = "/media/";
  constructor(private readonly root: string) {}

  private resolve(key: string): string {
    if (!isSafeKey(key)) throw new Error("Invalid media key");
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid media key");
    return full;
  }

  async put(key: string, data: Buffer) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data, { mode: 0o600 });
  }

  async get(key: string) {
    if (!isSafeKey(key)) return null;
    try {
      return { data: await readFile(this.resolve(key)), contentType: contentTypeOf(key) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }

  urlFor(key: string) {
    return this.publicBase + key;
  }
}

/** Keeps files in memory. Used by the tests. */
export class MemoryStorage implements MediaStorage {
  readonly driver = "memory";
  readonly publicBase = "/media/";
  readonly files = new Map<string, Buffer>();
  async put(key: string, data: Buffer) {
    if (!isSafeKey(key)) throw new Error("Invalid media key");
    this.files.set(key, data);
  }
  async get(key: string) {
    const data = this.files.get(key);
    return data ? { data, contentType: contentTypeOf(key) } : null;
  }
  async delete(key: string) {
    this.files.delete(key);
  }
  urlFor(key: string) {
    return this.publicBase + key;
  }
}

/** `env` is where Cloudinary's settings are read from; the server passes the real environment, tests pass their own. */
export function createStorage(driver: string, dataDir: string, env: Env = process.env): MediaStorage {
  if (driver === "local") return new LocalStorage(path.join(dataDir, "uploads"));
  if (driver === "cloudinary") return new CloudinaryStorage(readCloudinaryConfig(env));
  if (driver === "memory") return new MemoryStorage();
  throw new Error(`Unknown STORAGE_DRIVER "${driver}". Available: local, cloudinary, memory. To use another service, add a MediaStorage implementation in src/server/storage/ and choose it in createStorage.`);
}
