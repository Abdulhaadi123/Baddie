import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isPublicAdminPath, safeAdminPath } from "@/server/auth/paths";
import { LocalStorage, MemoryStorage, createStorage, isSafeKey } from "@/server/storage";
import { detectImage } from "@/server/storage/image";

/* The shop reads the bytes of an upload, never its name or the type the browser claims. These build the smallest
   headers that each format needs, so every branch of the reader can be tried on purpose. */

function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(40);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

function gif(version: "87a" | "89a", width: number, height: number): Buffer {
  const b = Buffer.alloc(32);
  b.write(`GIF${version}`, 0, "ascii");
  b.writeUInt16LE(width, 6);
  b.writeUInt16LE(height, 8);
  return b;
}

/** A JPEG segment: marker, a length that counts itself, then the body. */
function segment(marker: number, body: Buffer): Buffer {
  const s = Buffer.alloc(4 + body.length);
  s[0] = 0xff;
  s[1] = marker;
  s.writeUInt16BE(2 + body.length, 2);
  body.copy(s, 4);
  return s;
}

/** SOI, optional segments, then a start-of-frame segment carrying the size (SOF0 = baseline, SOF2 = progressive). */
function jpeg(width: number, height: number, { before = [], sof = 0xc0 }: { before?: Buffer[]; sof?: number } = {}): Buffer {
  const frame = Buffer.alloc(19);
  frame[0] = 0xff;
  frame[1] = sof;
  frame.writeUInt16BE(17, 2);
  frame[4] = 8;
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  frame[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...before, frame, Buffer.alloc(16)]);
}

function riff(chunk: string, fill: (b: Buffer) => void): Buffer {
  const b = Buffer.alloc(48);
  b.write("RIFF", 0, "ascii");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WEBP", 8, "ascii");
  b.write(chunk, 12, "ascii");
  fill(b);
  return b;
}

const webpLossy = (w: number, h: number) =>
  riff("VP8 ", (b) => {
    Buffer.from([0x9d, 0x01, 0x2a]).copy(b, 23);
    b.writeUInt16LE(w, 26);
    b.writeUInt16LE(h, 28);
  });

const webpLossless = (w: number, h: number) =>
  riff("VP8L", (b) => {
    b[20] = 0x2f;
    b.writeUInt32LE(((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), 21);
  });

const webpExtended = (w: number, h: number) =>
  riff("VP8X", (b) => {
    b.writeUIntLE(w - 1, 24, 3);
    b.writeUIntLE(h - 1, 27, 3);
  });

describe("detectImage: the file's own bytes decide", () => {
  it("reads the size of a PNG", () => {
    expect(detectImage(png(900, 1200))).toEqual({ mime: "image/png", ext: "png", width: 900, height: 1200 });
  });

  it("reads both versions of GIF", () => {
    expect(detectImage(gif("87a", 320, 200))).toEqual({ mime: "image/gif", ext: "gif", width: 320, height: 200 });
    expect(detectImage(gif("89a", 64, 64))).toEqual({ mime: "image/gif", ext: "gif", width: 64, height: 64 });
  });

  it("reads a JPEG after the usual leading segments, baseline or progressive", () => {
    const app0 = segment(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0"));
    expect(detectImage(jpeg(640, 480))).toEqual({ mime: "image/jpeg", ext: "jpg", width: 640, height: 480 });
    expect(detectImage(jpeg(1600, 900, { before: [app0] }))).toMatchObject({ width: 1600, height: 900 });
    expect(detectImage(jpeg(800, 800, { before: [app0], sof: 0xc2 }))).toMatchObject({ width: 800, height: 800 });
  });

  it("steps over tables, stand-alone markers and fill bytes to find the frame", () => {
    const tables = [segment(0xc4, Buffer.alloc(20)), segment(0xdb, Buffer.alloc(65)), segment(0xcc, Buffer.alloc(4))];
    expect(detectImage(jpeg(700, 500, { before: tables }))).toMatchObject({ width: 700, height: 500 });
    expect(detectImage(jpeg(700, 500, { before: [Buffer.from([0xff, 0xd0]), Buffer.from([0xff, 0x01])] }))).toMatchObject({ width: 700, height: 500 });
    expect(detectImage(jpeg(700, 500, { before: [Buffer.from([0xff, 0xff])] }))).toMatchObject({ width: 700, height: 500 });
  });

  it("does not take a size from bytes inside a comment that only look like a frame", () => {
    const fakeFrame = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x01, 0x00, 0x01, 0x03]);
    expect(detectImage(jpeg(640, 480, { before: [segment(0xfe, fakeFrame)] }))).toMatchObject({ width: 640, height: 480 });
  });

  it("reads WebP in its three forms", () => {
    expect(detectImage(webpLossy(512, 768))).toEqual({ mime: "image/webp", ext: "webp", width: 512, height: 768 });
    expect(detectImage(webpLossless(1000, 250))).toEqual({ mime: "image/webp", ext: "webp", width: 1000, height: 250 });
    expect(detectImage(webpExtended(4000, 3000))).toEqual({ mime: "image/webp", ext: "webp", width: 4000, height: 3000 });
  });

  it("refuses everything that is not one of those four pictures", () => {
    const refused: [string, Buffer][] = [
      ["empty", Buffer.alloc(0)],
      ["plain text", Buffer.from("this is not a picture, whatever the file is called")],
      ["an SVG with a script", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>')],
      ["an HTML page", Buffer.from("<!doctype html><html><body><script>alert(1)</script></body></html>")],
      ["a PDF", Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n".padEnd(64, " "))],
      ["a zip archive", Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(60)])],
      ["a program", Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46]), Buffer.alloc(60)])],
      ["a BMP", Buffer.concat([Buffer.from("BM"), Buffer.alloc(60)])],
      ["audio in a RIFF wrapper", (() => { const b = Buffer.alloc(48); b.write("RIFF", 0, "ascii"); b.write("WAVE", 8, "ascii"); b.write("fmt ", 12, "ascii"); return b; })()],
      ["a WebP with an unknown chunk", riff("VP8Z", () => undefined)],
      ["a PNG signature without its header chunk", (() => { const b = png(500, 500); b.write("IDAT", 12, "ascii"); return b; })()],
    ];
    for (const [what, bytes] of refused) expect(detectImage(bytes), what).toBeNull();
  });

  it("refuses files that stop in the middle of the header", () => {
    expect(detectImage(png(500, 500).subarray(0, 24))).toBeNull();
    expect(detectImage(png(500, 500).subarray(0, 8))).toBeNull();
    expect(detectImage(gif("89a", 100, 100).subarray(0, 8))).toBeNull();
    expect(detectImage(jpeg(640, 480).subarray(0, 8))).toBeNull();
    expect(detectImage(webpLossy(512, 512).subarray(0, 30))).toBeNull();
  });

  it("does not hang or crash on JPEG segments that lie about their length", () => {
    const endless = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff]), Buffer.alloc(40)]);
    const zero = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00]), Buffer.alloc(40)]);
    const justMarkers = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(30, 0xff)]);
    expect(detectImage(endless)).toBeNull();
    expect(detectImage(zero)).toBeNull();
    expect(detectImage(justMarkers)).toBeNull();
  });

  it("only looks at the start: a picture header in front of a script is still a picture, and is served as one", () => {
    // The media route sends the stored type with nosniff and a sandboxing policy, so such a file can never run.
    const polyglot = Buffer.concat([gif("89a", 100, 100), Buffer.from("<script>alert(1)</script>")]);
    expect(detectImage(polyglot)).toMatchObject({ mime: "image/gif" });
  });
});

describe("isSafeKey: which storage keys are allowed", () => {
  it("accepts plain lower-case keys with a picture extension", () => {
    for (const key of ["2026/12/k3j2h1x9abcdef0123.png", "a.png", "a/b/c.webp", "my_file-1.jpg", "x.jpeg", "x.gif", "0.png", "a-b_c/d-e_f.gif"]) {
      expect(isSafeKey(key), key).toBe(true);
    }
  });

  it("refuses anything that could point outside the uploads folder or at something else", () => {
    const refused = [
      "", "/", "/etc/passwd", "/abs/path.png", "../secret.png", "a/../b.png", "a/../../b.png", "./a.png", "a/./b.png", "a//b.png", "a/b.png/", "a\\b.png", "..\\a.png",
      ".hidden.png", "a/.hidden.png", "a..png", "a.png.exe", "a.png ", " a.png", "a b.png", "A.png", "a.PNG", "a.svg", "a.html", "a.txt", "a", "a.", ".png", "a/b",
      "a\0.png", "a\n.png", "%2e%2e/a.png", "a%2fb.png", "é.png", "a/é.png", "http://evil.test/a.png", "file:///etc/passwd.png", "c:/a.png",
    ];
    for (const key of refused) expect(isSafeKey(key), JSON.stringify(key)).toBe(false);
  });

  it("limits the length of a key", () => {
    expect(isSafeKey(`${"a".repeat(116)}.png`)).toBe(true); // 120 characters
    expect(isSafeKey(`${"a".repeat(117)}.png`)).toBe(false);
  });
});

describe("storage drivers", () => {
  let root: string;
  let storage: LocalStorage;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "baddie-storage-"));
    storage = new LocalStorage(path.join(root, "uploads"));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it("keeps a file and gives it back with its type; the file is private to the app's user", async () => {
    const data = Buffer.from([1, 2, 3, 4, 5]);
    await storage.put("2026/12/abc123.png", data);
    expect(await storage.get("2026/12/abc123.png")).toEqual({ data, contentType: "image/png" });
    await storage.put("2026/12/photo.jpg", data);
    expect(await storage.get("2026/12/photo.jpg")).toMatchObject({ contentType: "image/jpeg" });
    const mode = (await stat(path.join(root, "uploads", "2026", "12", "abc123.png"))).mode & 0o777;
    expect(mode & 0o077).toBe(0);
  });

  it("answers 'not there' for a missing file and for a key that is not allowed, without touching the disk", async () => {
    expect(await storage.get("2026/12/missing.png")).toBeNull();
    for (const key of ["../secret.png", "/etc/passwd", "a/../../b.png", "a.svg"]) expect(await storage.get(key), key).toBeNull();
  });

  it("refuses to write or delete outside its folder, and writes nothing when it refuses", async () => {
    for (const key of ["../escape.png", "a/../../escape.png", "/tmp/escape.png", "a/b.svg", "a\\..\\b.png", ".hidden.png", "UPPER.png"]) {
      await expect(storage.put(key, Buffer.from("x")), key).rejects.toThrow("Invalid media key");
      await expect(storage.delete(key), key).rejects.toThrow("Invalid media key");
    }
    expect(await readdir(root)).toEqual([]);
  });

  it("removes a file, and removing one that is not there is not an error", async () => {
    await storage.put("a/b.gif", Buffer.from("x"));
    await storage.delete("a/b.gif");
    expect(await storage.get("a/b.gif")).toBeNull();
    await expect(storage.delete("a/b.gif")).resolves.toBeUndefined();
  });

  it("builds the address the media route serves", () => {
    expect(storage.urlFor("2026/12/abc.png")).toBe("/media/2026/12/abc.png");
    expect(new MemoryStorage().urlFor("2026/12/abc.png")).toBe("/media/2026/12/abc.png");
  });

  it("the in-memory store used by the tests follows the same key rule", async () => {
    const memory = new MemoryStorage();
    await memory.put("a/b.webp", Buffer.from("x"));
    expect(await memory.get("a/b.webp")).toMatchObject({ contentType: "image/webp" });
    await expect(memory.put("../b.webp", Buffer.from("x"))).rejects.toThrow("Invalid media key");
    await memory.delete("a/b.webp");
    expect(await memory.get("a/b.webp")).toBeNull();
  });

  it("chooses a driver by name, and says how to add another when the name is unknown", () => {
    expect(createStorage("memory", "/anywhere")).toBeInstanceOf(MemoryStorage);
    const local = createStorage("local", path.join(root, "data"));
    expect(local).toBeInstanceOf(LocalStorage);
    expect(local.driver).toBe("local");
    expect(() => createStorage("s3", "/anywhere")).toThrow(/STORAGE_DRIVER[\s\S]*MediaStorage/);
  });
});

describe("safeAdminPath: where to go after signing in", () => {
  it("keeps paths inside the admin panel, with their query and fragment", () => {
    for (const p of ["/admin", "/admin/", "/admin/orders", "/admin/orders?status=new&page=2", "/admin/orders/ord_123#timeline", "/admin?welcome=1", "/admin/products/red-flag/edit"]) {
      expect(safeAdminPath(p), p).toBe(p);
    }
  });

  it("falls back for anything empty or missing", () => {
    expect(safeAdminPath(null)).toBe("/admin");
    expect(safeAdminPath(undefined)).toBe("/admin");
    expect(safeAdminPath("")).toBe("/admin");
    expect(safeAdminPath("", "/admin/orders")).toBe("/admin/orders");
  });

  it("will not send a signed-in admin to another site", () => {
    const hostile = [
      "https://evil.test", "http://evil.test/admin", "//evil.test", "///evil.test", "/\\evil.test", "\\\\evil.test", "javascript:alert(1)", "data:text/html,<script>alert(1)</script>",
      "/admin//evil.test", "/admin/\\evil.test", "/admin?next=//evil.test", "/admin?u=https://evil.test", "evil.test/admin", "admin", "@evil.test/admin",
    ];
    for (const p of hostile) expect(safeAdminPath(p), p).toBe("/admin");
  });

  it("only accepts /admin itself, not a look-alike prefix", () => {
    for (const p of ["/adminx", "/administrator", "/admin.evil", "/ADMIN", "/Admin/orders", "/api/admin/media", "/", "/orders"]) expect(safeAdminPath(p), p).toBe("/admin");
  });

  it("refuses control characters and header-splitting attempts", () => {
    for (const p of ["/admin/orders\r\nLocation: https://evil.test", "/admin\n/orders", "/admin/\u0000", "/admin/\u007f", "/admin/\ttab"]) expect(safeAdminPath(p), JSON.stringify(p)).toBe("/admin");
  });

  it("refuses very long values", () => {
    expect(safeAdminPath(`/admin/${"a".repeat(493)}`)).toBe(`/admin/${"a".repeat(493)}`); // 500 characters
    expect(safeAdminPath(`/admin/${"a".repeat(494)}`)).toBe("/admin");
  });

  it("never sends someone back to the sign-in pages or to sign-out, which would loop", () => {
    for (const p of ["/admin/login", "/admin/login?next=/admin/orders", "/admin/login#x", "/admin/logout", "/admin/forgot-password", "/admin/reset-password", "/admin/reset-password/abc123"]) {
      expect(safeAdminPath(p), p).toBe("/admin");
    }
  });
});

describe("isPublicAdminPath: what needs no session", () => {
  it("lists the three sign-in pages and what sits under them", () => {
    for (const p of ["/admin/login", "/admin/login/", "/admin/forgot-password", "/admin/reset-password", "/admin/reset-password/token123"]) expect(isPublicAdminPath(p), p).toBe(true);
  });

  it("treats everything else as private, including look-alikes", () => {
    for (const p of ["/admin", "/admin/", "/admin/orders", "/admin/loginx", "/admin/login-help", "/admin/logout", "/admin/staff/accept", "/admin/media", "/api/admin/media"]) expect(isPublicAdminPath(p), p).toBe(false);
  });
});
