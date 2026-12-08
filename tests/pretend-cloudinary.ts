import { createHash } from "node:crypto";
import { detectImage } from "@/server/storage/image";

/**
 * A small pretend of the parts of Cloudinary the shop uses, so the driver can be tried without the network.
 *
 * It checks what the real service checks: the account, the API key, a fresh timestamp, the signature (worked out here on
 * its own, not with the driver's function) and the allowed file types. It keeps the pictures by public id, hands them out
 * from a pretend CDN address, and remembers every call so a test can look at exactly what was sent.
 */

export interface PretendCall {
  method: string;
  url: string;
  fields: Record<string, string>;
  file: Buffer | null;
}

export interface PretendAccount {
  cloud: string;
  apiKey: string;
  apiSecret: string;
  /** milliseconds, like Date.now() */
  now: () => number;
}

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refuse = (status: number, message: string) => reply(status, { error: { message } });

const stringToSign = (signed: Record<string, string>) =>
  Object.keys(signed)
    .sort()
    .map((name) => `${name}=${signed[name]}`)
    .join("&");

async function readBody(body: unknown): Promise<{ fields: Record<string, string>; file: Buffer | null }> {
  const fields: Record<string, string> = {};
  let file: Buffer | null = null;
  if (body instanceof FormData) {
    for (const [name, value] of body.entries()) {
      if (typeof value === "string") fields[name] = value;
      else file = Buffer.from(await value.arrayBuffer());
    }
  } else if (body instanceof URLSearchParams) {
    for (const [name, value] of body.entries()) fields[name] = value;
  }
  return { fields, file };
}

export class PretendCloudinary {
  /** the stored pictures, by public id (the folder and name, without the file type) */
  readonly files = new Map<string, { data: Buffer; contentType: string }>();
  readonly calls: PretendCall[] = [];
  /** The hosts that were contacted. The shop should only ever talk to Cloudinary's API and CDN. */
  readonly hosts = new Set<string>();
  /** Makes requests misbehave: return a Response (or an Error to throw), or undefined to carry on as usual. */
  intercept: ((url: URL, init: RequestInit | undefined) => Response | Error | undefined) | null = null;

  constructor(private readonly account: PretendAccount) {}

  /** Everything that was sent, as one string, to check that a secret never left the server. */
  get everythingSent(): string {
    return JSON.stringify(this.calls.map((c) => ({ url: c.url, fields: c.fields })));
  }

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    this.hosts.add(url.hostname);
    const override = this.intercept?.(url, init);
    if (override instanceof Error) throw override;
    if (override) return override;
    if (url.hostname === "api.cloudinary.com") return this.api(url, init);
    if (url.hostname === "res.cloudinary.com") return this.delivery(url);
    throw new Error(`The pretend Cloudinary was asked to reach ${url.hostname}`);
  };

  private async api(url: URL, init: RequestInit | undefined): Promise<Response> {
    const { fields, file } = await readBody(init?.body);
    this.calls.push({ method: init?.method ?? "GET", url: url.href, fields, file });
    const route = /^\/v1_1\/([^/]+)\/image\/(upload|destroy)$/.exec(url.pathname);
    if (!route || init?.method !== "POST") return refuse(404, "Unknown API endpoint");
    const [, cloud, action] = route;
    if (cloud !== this.account.cloud) return refuse(401, `Invalid cloud_name ${cloud}`);
    if (fields.api_key !== this.account.apiKey) return refuse(401, "Invalid api_key");

    const { api_key: _key, signature, ...signed } = fields; // eslint-disable-line @typescript-eslint/no-unused-vars
    if (!/^\d+$/.test(signed.timestamp ?? "")) return refuse(400, "Missing required parameter - timestamp");
    if (Math.abs(Number(signed.timestamp) - this.account.now() / 1000) > 3600) return refuse(401, "Stale request - reported time is too far from the server time");
    const toSign = stringToSign(signed);
    const expected = createHash("sha1")
      .update(toSign + this.account.apiSecret)
      .digest("hex");
    if (signature !== expected) return refuse(401, `Invalid Signature ${signature}. String to sign - '${toSign}'.`);
    if (!signed.public_id) return refuse(400, "Missing required parameter - public_id");

    if (action === "destroy") return reply(200, { result: this.files.delete(signed.public_id) ? "ok" : "not found" });

    if (!file) return refuse(400, "Missing required parameter - file");
    const info = detectImage(file);
    const allowed = (signed.allowed_formats ?? "").split(",").filter(Boolean);
    const format = info?.ext === "jpg" ? ["jpg", "jpeg"] : info ? [info.ext] : [];
    if (allowed.length && !format.some((f) => allowed.includes(f))) return refuse(400, `Image file format ${info?.ext ?? "unknown"} not allowed`);
    if (!info) return refuse(400, "Invalid image file");
    this.files.set(signed.public_id, { data: file, contentType: info.mime });
    return reply(200, {
      public_id: signed.public_id,
      version: 1,
      format: info.ext,
      width: info.width,
      height: info.height,
      bytes: file.length,
      resource_type: "image",
      type: "upload",
      secure_url: `https://res.cloudinary.com/${this.account.cloud}/image/upload/v1/${signed.public_id}.${info.ext}`,
    });
  }

  /** The pretend CDN: `/<cloud>/image/upload/<public id>.<type>`, with or without a version segment. */
  private delivery(url: URL): Response {
    this.calls.push({ method: "GET", url: url.href, fields: {}, file: null });
    const match = new RegExp(`^/${this.account.cloud}/image/upload/(?:v\\d+/)?(.+)\\.(?:png|jpg|jpeg|webp|gif)$`).exec(url.pathname);
    const file = match ? this.files.get(match[1]) : undefined;
    if (!file) return new Response("Resource not found", { status: 404 });
    return new Response(new Uint8Array(file.data), { headers: { "content-type": file.contentType, "content-length": String(file.data.length) } });
  }
}

/** The smallest PNG header the shop's own check accepts (it reads the header, not the pixels). */
export function png(width: number, height: number, extra = 40): Buffer {
  const b = Buffer.alloc(33 + extra);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
