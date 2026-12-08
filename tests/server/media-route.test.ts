import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStorage, type MediaStorage } from "@/server/storage";
import { CloudinaryError, CloudinaryStorage } from "@/server/storage/cloudinary";
import { PretendCloudinary, png } from "../pretend-cloudinary";

/* GET /media/<key>: how the route behaves with the local drivers and, as a fallback for addresses saved before a switch,
   with Cloudinary (which normally serves pictures straight from its own CDN, so shoppers never reach this route). */

const holder = vi.hoisted(() => ({ ctx: null as { storage: MediaStorage } | null }));
vi.mock("@/server/context", () => ({ getContext: async () => holder.ctx }));

import { GET } from "@/app/media/[...key]/route";

const ask = (path: string) => GET(new Request(`http://shop.test/media/${path}`), { params: Promise.resolve({ key: path.split("/") }) });

describe("GET /media/<key> with local storage", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    holder.ctx = { storage };
  });

  it("serves a stored picture as an image that cannot be mistaken for anything else, and caches it for good", async () => {
    const bytes = png(900, 1200);
    await storage.put("2026/12/abc123.png", bytes);
    const response = await ask("2026/12/abc123.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(response.headers.get("cache-control")).toContain("immutable");
    expect(response.headers.get("content-length")).toBe(String(bytes.length));
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it("answers 404, with nothing to cache, for a picture that is not there or a key that is not allowed", async () => {
    for (const path of ["2026/12/missing.png", "2026/12/UPPER.png", "a.svg", "2026/12/x.html", "../secret.png", "2026/12/%2e%2e.png"]) {
      const response = await ask(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get("cache-control"), path).toBeNull();
    }
  });
});

describe("GET /media/<key> with Cloudinary", () => {
  let pretend: PretendCloudinary;
  beforeEach(() => {
    pretend = new PretendCloudinary({ cloud: "my-cloud", apiKey: "123456789012345", apiSecret: "s3cr3t-Value_xyz-789", now: () => Date.now() });
    holder.ctx = { storage: new CloudinaryStorage({ cloudName: "my-cloud", apiKey: "123456789012345", apiSecret: "s3cr3t-Value_xyz-789", folder: "baddie" }, { fetch: pretend.fetch }) };
  });

  it("fetches a stored picture from the CDN and serves it with the same safe headers", async () => {
    const bytes = png(900, 1200);
    pretend.files.set("baddie/2026/12/abc123", { data: bytes, contentType: "image/png" });
    const response = await ask("2026/12/abc123.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
    expect(pretend.calls.map((c) => c.url)).toEqual(["https://res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc123.png"]);
  });

  it("answers 404 for a picture Cloudinary does not have, and for anything that is not an image", async () => {
    expect((await ask("2026/12/missing.png")).status).toBe(404);
    pretend.files.set("baddie/2026/12/page", { data: Buffer.from("<script>alert(1)</script>"), contentType: "text/html" });
    expect((await ask("2026/12/page.png")).status).toBe(404);
  });

  it("does not even ask Cloudinary about a key that is not allowed", async () => {
    for (const path of ["2026/12/UPPER.png", "a.svg", "../secret.png", "2026/12/%2e%2e.png", "a//b.png"]) {
      expect((await ask(path)).status, path).toBe(404);
    }
    expect(pretend.calls).toHaveLength(0);
  });

  it("fails loudly, and so cannot be cached as a missing picture, when Cloudinary cannot be reached", async () => {
    pretend.intercept = () => new Error("connect ECONNREFUSED");
    await expect(ask("2026/12/abc123.png")).rejects.toBeInstanceOf(CloudinaryError);
  });
});
