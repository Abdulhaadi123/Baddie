import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { MIME_BY_EXT } from "./image";

/**
 * File storage for uploaded pictures. The admin panel and the `/media/...` route only use this interface, so moving
 * uploads to S3, Cloudflare R2, Supabase Storage or Cloudinary means adding one class here and choosing it with
 * STORAGE_DRIVER in `createStorage`. Keys look like `2026/12/k3j2h1x9.png`.
 */
export interface MediaStorage {
  readonly driver: string;
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
  /** the address pages use for this file (served by app/media/[...key]/route.ts for the local driver) */
  urlFor(key: string): string;
}

/** Only plain, relative, lower-case keys: no dot segments, no leading slash, no odd characters. */
export const isSafeKey = (key: string): boolean =>
  /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*\.(png|jpg|jpeg|webp|gif)$/.test(key) && key.length <= 120;

const contentTypeOf = (key: string) => MIME_BY_EXT[key.split(".").pop() ?? ""] ?? "application/octet-stream";

export class LocalStorage implements MediaStorage {
  readonly driver = "local";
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
    return `/media/${key}`;
  }
}

/** Keeps files in memory. Used by the tests. */
export class MemoryStorage implements MediaStorage {
  readonly driver = "memory";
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
    return `/media/${key}`;
  }
}

export function createStorage(driver: string, dataDir: string): MediaStorage {
  if (driver === "local") return new LocalStorage(path.join(dataDir, "uploads"));
  if (driver === "memory") return new MemoryStorage();
  throw new Error(`Unknown STORAGE_DRIVER "${driver}". Available: local, memory. To use cloud storage, add a MediaStorage implementation in src/server/storage/index.ts.`);
}
