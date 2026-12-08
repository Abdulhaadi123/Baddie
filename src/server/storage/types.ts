import { MIME_BY_EXT } from "./image";

/**
 * File storage for uploaded pictures. The admin panel and the `/media/...` route only use this interface, so moving
 * uploads to another service means adding one class next to `cloudinary.ts` and choosing it with STORAGE_DRIVER in
 * `createStorage`. Keys look like `2026/12/k3j2h1x9.png`.
 */
export interface MediaStorage {
  readonly driver: string;
  /** The start of every address `urlFor` returns (`/media/`, or the CDN folder of a cloud driver). The product form accepts pictures that start with it. */
  readonly publicBase: string;
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
  /** the address pages use for this file: `publicBase` + the key */
  urlFor(key: string): string;
}

/** Only plain, relative, lower-case keys: no dot segments, no leading slash, no odd characters. */
export const isSafeKey = (key: string): boolean =>
  /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*\.(png|jpg|jpeg|webp|gif)$/.test(key) && key.length <= 120;

export const contentTypeOf = (key: string) => MIME_BY_EXT[key.split(".").pop() ?? ""] ?? "application/octet-stream";
