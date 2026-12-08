import "server-only";
import { createHash } from "node:crypto";
import { detectImage } from "./image";
import { contentTypeOf, isSafeKey, type MediaStorage } from "./types";

/**
 * Pictures kept on Cloudinary (https://cloudinary.com): the uploads go to its signed REST API, and pages show them from
 * its CDN, so a picture never passes through this server on its way to a shopper. It uses plain `fetch` (no SDK), signs
 * every call the way Cloudinary documents (see `signCloudinaryParams`) and never sends the API secret anywhere.
 *
 * Turn it on with STORAGE_DRIVER=cloudinary plus CLOUDINARY_URL (or the three CLOUDINARY_* parts), see `.env.example`.
 */

export interface CloudinarySettings {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  /** every picture's public id starts with this folder, so the shop's files stay together in an account shared with other things */
  folder: string;
}

/** environment variables: `process.env` fits, and so does a plain object in a test */
export type Env = Readonly<Record<string, string | undefined>>;

const CLOUD_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/;
const API_KEY = /^[A-Za-z0-9_-]{4,64}$/;
const API_SECRET = /^[\x21-\x7e]{8,128}$/; // visible characters only: a pasted space or line break is a mistake
/** up to three levels, kept short enough that a full picture address always fits the 200 characters the product form allows */
const FOLDER = /^[a-z0-9][a-z0-9_-]{0,17}(\/[a-z0-9][a-z0-9_-]{0,17}){0,2}$/;
const DEFAULT_FOLDER = "baddie";

const API_BASE = "https://api.cloudinary.com/v1_1";
const CDN_BASE = "https://res.cloudinary.com";
/** The only kinds of file Cloudinary is asked to accept, so even a bug in our own check could not store an SVG or a script. */
const ALLOWED_FORMATS = "png,jpg,jpeg,webp,gif";
/** Uploads are limited to 5 MB here; Cloudinary may hand back a re-encoded copy, so allow some room. */
const MAX_DELIVERED_BYTES = 10 * 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 30_000;
const CALL_TIMEOUT_MS = 15_000;

/** Reads `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`, the one-line form shown in the Cloudinary dashboard. */
function parseCloudinaryUrl(raw: string): { apiKey: string; apiSecret: string; cloudName: string } | null {
  const match = /^cloudinary:\/\/([^:@\s/]+):([^@\s/]+)@([^\s/?#]+)/.exec(raw);
  if (!match) return null;
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  return { apiKey: decode(match[1]), apiSecret: decode(match[2]), cloudName: match[3] };
}

/**
 * The Cloudinary account name from the environment, or null when there is none (or it is not a valid name). `next.config.ts`
 * needs it to allow that account's picture address, and keeps its own copy of these few lines because the config file runs
 * before the app's code can be loaded; tests check the two agree.
 */
export function cloudinaryCloudName(env: Env = process.env): string | null {
  const url = env.CLOUDINARY_URL?.trim();
  const name = env.CLOUDINARY_CLOUD_NAME?.trim() || (url ? parseCloudinaryUrl(url)?.cloudName : "") || "";
  return CLOUD_NAME.test(name) ? name : null;
}

/**
 * The settings for the Cloudinary driver. The single CLOUDINARY_URL from the dashboard works; so do the separate
 * CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, which win when both are given. Anything missing or
 * odd stops the server with a message that names the variable (and never repeats a secret).
 */
export function readCloudinaryConfig(env: Env = process.env): CloudinarySettings {
  const url = env.CLOUDINARY_URL?.trim();
  const fromUrl = url ? parseCloudinaryUrl(url) : null;
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl?.cloudName || "";
  const apiKey = env.CLOUDINARY_API_KEY?.trim() || fromUrl?.apiKey || "";
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim() || fromUrl?.apiSecret || "";
  const folder = (env.CLOUDINARY_FOLDER ?? "").trim().replace(/^\/+|\/+$/g, "") || DEFAULT_FOLDER;

  const problems: string[] = [];
  if (!cloudName) problems.push("the cloud name is missing (CLOUDINARY_CLOUD_NAME)");
  else if (!CLOUD_NAME.test(cloudName)) problems.push("CLOUDINARY_CLOUD_NAME can only use letters, numbers, dashes and underscores");
  if (!apiKey) problems.push("the API key is missing (CLOUDINARY_API_KEY)");
  else if (!API_KEY.test(apiKey)) problems.push("CLOUDINARY_API_KEY can only use letters, numbers, dashes and underscores");
  if (!apiSecret) problems.push("the API secret is missing (CLOUDINARY_API_SECRET)");
  else if (!API_SECRET.test(apiSecret)) problems.push("CLOUDINARY_API_SECRET must be 8 to 128 visible characters with no spaces");
  if (!FOLDER.test(folder)) problems.push("CLOUDINARY_FOLDER can use lower-case letters, numbers, dashes and underscores, in up to three short levels like shops/baddie");
  if (url && !fromUrl && (!cloudName || !apiKey || !apiSecret)) problems.push("CLOUDINARY_URL must look like cloudinary://API_KEY:API_SECRET@CLOUD_NAME");
  if (problems.length) {
    throw new Error(
      `STORAGE_DRIVER=cloudinary is not set up: ${problems.join("; ")}. Copy CLOUDINARY_URL from the Cloudinary dashboard (Settings, API Keys) or set the three CLOUDINARY_* values. See .env.example.`,
    );
  }
  return { cloudName, apiKey, apiSecret, folder };
}

/**
 * Cloudinary's request signature: take every parameter of the request except the file and the credentials (but with the
 * timestamp), write them as `name=value`, sort by name, join with `&`, append the API secret and hash with SHA-1. The
 * result is sent as `signature`; the secret itself is never sent. The documented example (secret `abcd`) is a test.
 */
export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const text = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return createHash("sha1")
    .update(text + apiSecret)
    .digest("hex");
}

/** A call to Cloudinary failed. The message says what went wrong and never contains a credential. */
export class CloudinaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudinaryError";
  }
}

const reason = (error: unknown): string => {
  if (!(error instanceof Error)) return "unknown error";
  if (error.name === "TimeoutError" || error.name === "AbortError") return "it took too long";
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : error.message;
};

export interface CloudinaryOptions {
  /** the function used to make requests (the tests give a pretend Cloudinary) */
  fetch?: typeof fetch;
  /** the clock, in milliseconds, used for the signed timestamp */
  now?: () => number;
}

export class CloudinaryStorage implements MediaStorage {
  readonly driver = "cloudinary";
  readonly publicBase: string;
  private readonly http: typeof fetch;
  private readonly clock: () => number;

  constructor(
    private readonly settings: CloudinarySettings,
    options: CloudinaryOptions = {},
  ) {
    this.publicBase = `${CDN_BASE}/${settings.cloudName}/image/upload/${settings.folder}/`;
    this.http = options.fetch ?? ((input, init) => fetch(input, init));
    this.clock = options.now ?? (() => Date.now());
  }

  /** `2026/12/ab12.png` is stored as the public id `baddie/2026/12/ab12`: Cloudinary adds the file type back in the address. */
  private publicId(key: string): string {
    if (!isSafeKey(key)) throw new Error("Invalid media key");
    return `${this.settings.folder}/${key.replace(/\.[a-z]+$/, "")}`;
  }

  /** the request's own fields plus the timestamp, the API key and the signature */
  private signed(fields: Record<string, string>): Record<string, string> {
    const withTime = { ...fields, timestamp: String(Math.floor(this.clock() / 1000)) };
    return { ...withTime, api_key: this.settings.apiKey, signature: signCloudinaryParams(withTime, this.settings.apiSecret) };
  }

  private async call(action: "upload" | "destroy", body: FormData | URLSearchParams, timeoutMs: number): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.http(`${API_BASE}/${this.settings.cloudName}/image/${action}`, {
        method: "POST",
        body,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new CloudinaryError(`Could not reach Cloudinary (${reason(error)}).`);
    }
    const text = await response.text().catch(() => "");
    let answer: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === "object") answer = parsed as Record<string, unknown>;
    } catch {
      // not JSON: handled below
    }
    const refusal = answer?.error && typeof answer.error === "object" ? (answer.error as { message?: unknown }).message : undefined;
    if (!response.ok || refusal) {
      throw new CloudinaryError(`Cloudinary refused the request (HTTP ${response.status}): ${typeof refusal === "string" ? refusal.slice(0, 300) : "no reason given"}`);
    }
    if (!answer) throw new CloudinaryError("Cloudinary sent an answer that could not be read.");
    return answer;
  }

  async put(key: string, data: Buffer) {
    const publicId = this.publicId(key);
    const form = new FormData();
    for (const [name, value] of Object.entries(this.signed({ allowed_formats: ALLOWED_FORMATS, public_id: publicId }))) form.set(name, value);
    form.set("file", new Blob([new Uint8Array(data)], { type: contentTypeOf(key) }), key.split("/").pop());
    const answer = await this.call("upload", form, UPLOAD_TIMEOUT_MS);
    // If the picture ended up under another name, the address we would record leads nowhere: say so now, not on the shop page.
    if (answer.public_id !== publicId) throw new CloudinaryError("Cloudinary stored the picture under a different name than the one asked for.");
  }

  async get(key: string) {
    if (!isSafeKey(key)) return null;
    let response: Response;
    try {
      response = await this.http(this.urlFor(key), { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
    } catch (error) {
      throw new CloudinaryError(`Could not fetch the picture from Cloudinary (${reason(error)}).`);
    }
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (response.status === 404 || declared > MAX_DELIVERED_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new CloudinaryError(`Cloudinary answered HTTP ${response.status} for a picture.`);
    }
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > MAX_DELIVERED_BYTES) return null;
    // What goes back to the browser is decided by the bytes, not by what the other side claims.
    const info = detectImage(data);
    return info ? { data, contentType: info.mime } : null;
  }

  async delete(key: string) {
    const publicId = this.publicId(key);
    // `invalidate` also clears the CDN's cached copies, so a deleted picture stops showing up.
    const answer = await this.call("destroy", new URLSearchParams(this.signed({ invalidate: "true", public_id: publicId })), CALL_TIMEOUT_MS);
    // "not found" means it is already gone, which is what was wanted.
    if (answer.result !== "ok" && answer.result !== "not found") throw new CloudinaryError(`Cloudinary could not delete the picture (${String(answer.result)}).`);
  }

  urlFor(key: string) {
    if (!isSafeKey(key)) throw new Error("Invalid media key");
    return this.publicBase + key;
  }
}
