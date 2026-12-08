import { afterEach, describe, expect, it, vi } from "vitest";
import { isShopPicture, saveProduct, type ProductInput } from "@/server/services/admin/catalog";
import { deleteMedia, listMedia, mediaUsage, saveUpload } from "@/server/services/admin/media";
import type { Actor } from "@/server/services/audit";
import { createStorage, LocalStorage, MemoryStorage } from "@/server/storage";
import { CloudinaryError, CloudinaryStorage, cloudinaryCloudName, readCloudinaryConfig, signCloudinaryParams, type CloudinarySettings } from "@/server/storage/cloudinary";
import { createTestContext } from "../helpers";
import { PretendCloudinary, png } from "../pretend-cloudinary";

/*
 * The Cloudinary driver cannot be tried against the real service from here, so these tests use a pretend one that checks
 * what the real one checks (account, API key, fresh timestamp, signature, allowed file types) and keeps every call for
 * inspection. The signature itself is also checked against the examples in Cloudinary's documentation.
 */

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "owner" };

const SETTINGS: CloudinarySettings = { cloudName: "my-cloud", apiKey: "123456789012345", apiSecret: "s3cr3t-Value_xyz-789", folder: "baddie" };
const NOW = Date.parse("2026-12-08T10:00:00.000Z");
const ONE_LINE = "cloudinary://123456789012345:abcDEF_ghi-JKL123@my-cloud";
const UNSAFE_KEYS = ["../a.png", "/etc/passwd", "a/../b.png", "a.svg", "A.png", "a b.png", "a\\b.png", ".hidden.png", "a/b.png?x=1", "a//b.png", "", `${"x".repeat(121)}.png`];
const BAD_ENV_BASE = { CLOUDINARY_CLOUD_NAME: "my-cloud", CLOUDINARY_API_KEY: "123456789012345", CLOUDINARY_API_SECRET: "abcdefgh12345" };

function setup(over: Partial<CloudinarySettings> = {}) {
  const state = { now: NOW };
  const settings = { ...SETTINGS, ...over };
  const pretend = new PretendCloudinary({ cloud: SETTINGS.cloudName, apiKey: SETTINGS.apiKey, apiSecret: SETTINGS.apiSecret, now: () => state.now });
  const storage = new CloudinaryStorage(settings, { fetch: pretend.fetch, now: () => state.now });
  return { state, pretend, storage };
}

const messageOf = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  return "";
};

describe("Cloudinary request signatures", () => {
  it("reproduces the two examples in Cloudinary's own documentation", () => {
    expect(signCloudinaryParams({ timestamp: 1315060510 }, "abcd")).toBe("a21ad0f63beb4de2e5575204b79ab90bffb02c10");
    expect(signCloudinaryParams({ eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 }, "abcd")).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("sorts the fields by name, so the order they are given in does not matter", () => {
    const a = signCloudinaryParams({ timestamp: 1, public_id: "x", invalidate: "true" }, "abcdefgh");
    const b = signCloudinaryParams({ invalidate: "true", timestamp: 1, public_id: "x" }, "abcdefgh");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{40}$/);
  });

  it("changes when any field, or the secret, changes", () => {
    const base = signCloudinaryParams({ public_id: "x", timestamp: 1 }, "abcdefgh");
    expect(signCloudinaryParams({ public_id: "y", timestamp: 1 }, "abcdefgh")).not.toBe(base);
    expect(signCloudinaryParams({ public_id: "x", timestamp: 2 }, "abcdefgh")).not.toBe(base);
    expect(signCloudinaryParams({ public_id: "x", timestamp: 1, invalidate: "true" }, "abcdefgh")).not.toBe(base);
    expect(signCloudinaryParams({ public_id: "x", timestamp: 1 }, "abcdefgi")).not.toBe(base);
  });
});

describe("Cloudinary settings from the environment", () => {
  it("reads the one-line value shown in the Cloudinary dashboard", () => {
    expect(readCloudinaryConfig({ CLOUDINARY_URL: ONE_LINE })).toEqual({ cloudName: "my-cloud", apiKey: "123456789012345", apiSecret: "abcDEF_ghi-JKL123", folder: "baddie" });
  });

  it("reads the three separate values too, and they win over the one-line value piece by piece", () => {
    expect(readCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: "other-cloud", CLOUDINARY_API_KEY: "999999", CLOUDINARY_API_SECRET: "another-secret-1" })).toEqual({ cloudName: "other-cloud", apiKey: "999999", apiSecret: "another-secret-1", folder: "baddie" });
    expect(readCloudinaryConfig({ CLOUDINARY_URL: ONE_LINE, CLOUDINARY_API_SECRET: "rotated-secret-2" })).toEqual({ cloudName: "my-cloud", apiKey: "123456789012345", apiSecret: "rotated-secret-2", folder: "baddie" });
  });

  it("forgives pasted spaces and line breaks, decodes a percent-encoded secret, and tidies the folder", () => {
    expect(readCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: " my-cloud\n", CLOUDINARY_API_KEY: "123456\r\n", CLOUDINARY_API_SECRET: " abcdefgh12 ", CLOUDINARY_FOLDER: " /shops/baddie/ " })).toEqual({ cloudName: "my-cloud", apiKey: "123456", apiSecret: "abcdefgh12", folder: "shops/baddie" });
    expect(readCloudinaryConfig({ CLOUDINARY_URL: "cloudinary://123456:ab%2Fcdefgh1@my-cloud" }).apiSecret).toBe("ab/cdefgh1");
    expect(readCloudinaryConfig({ CLOUDINARY_URL: "cloudinary://123456:abcdefgh1@my-cloud?secure_distribution=img.example.com" }).cloudName).toBe("my-cloud");
    expect(readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_FOLDER: "/" }).folder).toBe("baddie");
  });

  it("ignores a damaged one-line value when the three separate values are all there", () => {
    expect(readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_URL: "garbage" }).cloudName).toBe("my-cloud");
  });

  it("stops with a message that names what is missing", () => {
    const message = messageOf(() => readCloudinaryConfig({}));
    expect(message).toMatch(/STORAGE_DRIVER=cloudinary is not set up/);
    for (const name of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLOUDINARY_URL"]) expect(message).toContain(name);
    expect(messageOf(() => readCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: "my-cloud", CLOUDINARY_API_KEY: "123456" }))).toMatch(/API secret is missing/);
  });

  it("refuses odd values and never repeats a secret in the message", () => {
    for (const cloud of ["my cloud", "a/b", "../x", "x.y", "-lead", "a".repeat(64), "my@cloud", "my:80"]) {
      expect(messageOf(() => readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_CLOUD_NAME: cloud })), cloud).toContain("CLOUDINARY_CLOUD_NAME");
    }
    for (const key of ["12 34", "a/b", "abc", "k".repeat(65)]) {
      expect(messageOf(() => readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_API_KEY: key })), key).toContain("CLOUDINARY_API_KEY");
    }
    for (const secret of ["short", "has space inside", "tab\tinside!", "x".repeat(129), "ünïcödé-secret"]) {
      const message = messageOf(() => readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_API_SECRET: secret }));
      expect(message, secret).toContain("CLOUDINARY_API_SECRET");
      expect(message).not.toContain(secret);
    }
    for (const folder of ["Shop", "a/b/c/d", "../x", "x y", "a".repeat(19), "a//b", ".hidden", "-x", "a/../b"]) {
      expect(messageOf(() => readCloudinaryConfig({ ...BAD_ENV_BASE, CLOUDINARY_FOLDER: folder })), folder).toContain("CLOUDINARY_FOLDER");
    }
    const damaged = messageOf(() => readCloudinaryConfig({ CLOUDINARY_URL: "http://1234:supersecret99@my-cloud" }));
    expect(damaged).toContain("cloudinary://API_KEY:API_SECRET@CLOUD_NAME");
    expect(damaged).not.toContain("supersecret99");
  });

  it("makes picture addresses that fit the 200 characters the product form allows, even at the longest settings", () => {
    const folder = [..."abc"].map((c) => c.repeat(18)).join("/");
    const settings = readCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: "c".repeat(63), CLOUDINARY_API_KEY: "123456", CLOUDINARY_API_SECRET: "abcdefgh12", CLOUDINARY_FOLDER: folder });
    const address = new CloudinaryStorage(settings).urlFor(`2026/12/${"f".repeat(18)}.webp`);
    expect(address.length).toBeLessThanOrEqual(200);
  });

  it("finds the account name the same way for next.config.ts", () => {
    expect(cloudinaryCloudName({})).toBeNull();
    expect(cloudinaryCloudName({ CLOUDINARY_URL: ONE_LINE })).toBe("my-cloud");
    expect(cloudinaryCloudName({ CLOUDINARY_CLOUD_NAME: "name-wins", CLOUDINARY_URL: ONE_LINE })).toBe("name-wins");
    expect(cloudinaryCloudName({ CLOUDINARY_CLOUD_NAME: "bad name" })).toBeNull();
    expect(cloudinaryCloudName({ CLOUDINARY_URL: "http://a:b@c" })).toBeNull();
  });
});

describe("next.config.ts allows exactly the account the driver uses", () => {
  afterEach(() => vi.unstubAllEnvs());

  type Pattern = { protocol?: string; hostname: string; port?: string; pathname?: string; search?: string };
  const patternsFor = async (env: Record<string, string>): Promise<Pattern[]> => {
    for (const name of ["CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME"]) vi.stubEnv(name, env[name] ?? "");
    vi.resetModules(); // the config reads the environment once, when it is loaded
    const config = (await import("../../next.config")).default;
    return (config.images?.remotePatterns ?? []) as Pattern[];
  };

  const cases: Record<string, string>[] = [
    {},
    { CLOUDINARY_CLOUD_NAME: "my-cloud" },
    { CLOUDINARY_URL: ONE_LINE },
    { CLOUDINARY_CLOUD_NAME: "name-wins", CLOUDINARY_URL: ONE_LINE },
    { CLOUDINARY_CLOUD_NAME: " padded \n" },
    { CLOUDINARY_CLOUD_NAME: "bad name" },
    { CLOUDINARY_CLOUD_NAME: "../x" },
    { CLOUDINARY_CLOUD_NAME: "a/**" },
    { CLOUDINARY_URL: "http://a:b@c" },
    { CLOUDINARY_URL: "cloudinary://1234:abcdefgh@evil.test/x" },
    { CLOUDINARY_URL: "cloudinary://1234:abcdefgh@my-cloud?x=1" },
    { CLOUDINARY_URL: "not a url" },
  ];

  for (const env of cases) {
    it(`agrees with the driver for ${JSON.stringify(env)}`, async () => {
      const cloud = cloudinaryCloudName({ CLOUDINARY_URL: env.CLOUDINARY_URL, CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME });
      const patterns = await patternsFor(env);
      if (!cloud) return expect(patterns).toEqual([]);
      expect(patterns).toEqual([{ protocol: "https", hostname: "res.cloudinary.com", port: "", pathname: `/${cloud}/image/upload/**`, search: "" }]);
      // and every address the driver makes is inside what is allowed
      const address = new URL(new CloudinaryStorage({ ...SETTINGS, cloudName: cloud }).urlFor("2026/12/abc123.png"));
      expect(address.hostname).toBe(patterns[0].hostname);
      expect(address.pathname.startsWith((patterns[0].pathname ?? "").replace(/\*\*$/, ""))).toBe(true);
      expect(address.search).toBe("");
    });
  }
});

describe("the Cloudinary driver", () => {
  it("serves pictures from its own CDN folder, never through this server", () => {
    const { storage } = setup();
    expect(storage.driver).toBe("cloudinary");
    expect(storage.publicBase).toBe("https://res.cloudinary.com/my-cloud/image/upload/baddie/");
    expect(storage.urlFor("2026/12/abc123.png")).toBe("https://res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc123.png");
    expect(new CloudinaryStorage({ ...SETTINGS, folder: "shops/baddie" }).urlFor("a/b.webp")).toBe("https://res.cloudinary.com/my-cloud/image/upload/shops/baddie/a/b.webp");
    for (const key of UNSAFE_KEYS) expect(() => storage.urlFor(key), key).toThrow("Invalid media key");
  });

  it("every driver makes its addresses from its publicBase and the key", () => {
    for (const storage of [setup().storage, new MemoryStorage(), new LocalStorage("/tmp/unused")]) {
      expect(storage.urlFor("2026/12/abc.png"), storage.driver).toBe(`${storage.publicBase}2026/12/abc.png`);
    }
  });

  it("uploads one signed request: the picture, its public id without a file type, and no secret", async () => {
    const { storage, pretend } = setup();
    const bytes = png(900, 1200);
    await storage.put("2026/12/abc123.png", bytes);
    expect(pretend.calls).toHaveLength(1);
    const [call] = pretend.calls;
    expect(call).toMatchObject({ method: "POST", url: "https://api.cloudinary.com/v1_1/my-cloud/image/upload" });
    expect(call.fields).toMatchObject({ api_key: SETTINGS.apiKey, public_id: "baddie/2026/12/abc123", allowed_formats: "png,jpg,jpeg,webp,gif", timestamp: String(Math.floor(NOW / 1000)) });
    expect(call.fields.signature).toMatch(/^[0-9a-f]{40}$/);
    expect(call.file?.equals(bytes)).toBe(true);
    expect(pretend.files.get("baddie/2026/12/abc123")?.data.equals(bytes)).toBe(true);
    expect(pretend.everythingSent).not.toContain(SETTINGS.apiSecret);
    expect([...pretend.hosts]).toEqual(["api.cloudinary.com"]);
  });

  it("stamps each request with the current time, so an old signature cannot be replayed later", async () => {
    const { storage, pretend, state } = setup();
    await storage.put("a/one.png", png(100, 100));
    state.now += 90 * 60_000;
    await storage.put("a/two.png", png(100, 100));
    const [first, second] = pretend.calls;
    expect(Number(second.fields.timestamp) - Number(first.fields.timestamp)).toBe(90 * 60);
    expect(second.fields.signature).not.toBe(first.fields.signature);
  });

  it("reads a picture back from the CDN and decides its type from the bytes, not from what the CDN says", async () => {
    const { storage, pretend } = setup();
    const bytes = png(900, 1200);
    await storage.put("2026/12/abc123.png", bytes);
    const got = await storage.get("2026/12/abc123.png");
    expect(got?.contentType).toBe("image/png");
    expect(got?.data.equals(bytes)).toBe(true);
    expect(pretend.calls.at(-1)?.url).toBe("https://res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc123.png");
    pretend.files.set("baddie/2026/12/lie", { data: png(100, 100), contentType: "text/html" });
    expect((await storage.get("2026/12/lie.png"))?.contentType).toBe("image/png");
  });

  it("finds nothing for a missing picture, an unsafe key, or a file that is not an image, and asks nobody about unsafe keys", async () => {
    const { storage, pretend } = setup();
    expect(await storage.get("2026/12/missing.png")).toBeNull();
    pretend.files.set("baddie/2026/12/page", { data: Buffer.from("<html><script>alert(1)</script></html>"), contentType: "text/html" });
    expect(await storage.get("2026/12/page.png")).toBeNull();
    const before = pretend.calls.length;
    for (const key of UNSAFE_KEYS) expect(await storage.get(key), key).toBeNull();
    expect(pretend.calls).toHaveLength(before);
  });

  it("will not load a huge file, whether it announces its size or not", async () => {
    const { storage, pretend } = setup();
    const huge = 11 * 1024 * 1024;
    pretend.intercept = () => new Response("x", { headers: { "content-length": String(huge) } });
    expect(await storage.get("2026/12/a.png")).toBeNull();
    pretend.intercept = () => new Response(new Uint8Array(huge));
    expect(await storage.get("2026/12/a.png")).toBeNull();
  });

  it("says so when Cloudinary is unwell, instead of reporting a missing picture", async () => {
    const { storage, pretend } = setup();
    pretend.intercept = () => new Response("Bad gateway", { status: 502 });
    await expect(storage.get("2026/12/a.png")).rejects.toThrow(/HTTP 502/);
    pretend.intercept = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    await expect(storage.get("2026/12/a.png")).rejects.toThrow("Could not fetch the picture from Cloudinary (ENOTFOUND)");
    pretend.intercept = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    await expect(storage.get("2026/12/a.png")).rejects.toBeInstanceOf(CloudinaryError);
  });

  it("deletes with a signed request that also clears the CDN's copies, and a picture already gone is not an error", async () => {
    const { storage, pretend } = setup();
    await storage.put("2026/12/abc123.png", png(300, 300));
    await storage.delete("2026/12/abc123.png");
    const destroy = pretend.calls.at(-1)!;
    expect(destroy).toMatchObject({ method: "POST", url: "https://api.cloudinary.com/v1_1/my-cloud/image/destroy" });
    expect(destroy.fields).toMatchObject({ api_key: SETTINGS.apiKey, public_id: "baddie/2026/12/abc123", invalidate: "true", timestamp: String(Math.floor(NOW / 1000)) });
    expect(pretend.files.size).toBe(0);
    await expect(storage.delete("2026/12/abc123.png")).resolves.toBeUndefined();
    expect(pretend.everythingSent).not.toContain(SETTINGS.apiSecret);
  });

  it("refuses unsafe keys before any request is made", async () => {
    const { storage, pretend } = setup();
    for (const key of UNSAFE_KEYS) {
      await expect(storage.put(key, Buffer.from("x")), key).rejects.toThrow("Invalid media key");
      await expect(storage.delete(key), key).rejects.toThrow("Invalid media key");
    }
    expect(pretend.calls).toHaveLength(0);
  });

  it("never follows a redirect, always has a time limit, and only talks to Cloudinary", async () => {
    const { storage, pretend } = setup();
    const seen: { redirect?: string; limited: boolean }[] = [];
    pretend.intercept = (_url, init) => {
      seen.push({ redirect: init?.redirect, limited: init?.signal instanceof AbortSignal });
      return undefined;
    };
    await storage.put("a/b.png", png(100, 100));
    await storage.get("a/b.png");
    await storage.delete("a/b.png");
    expect(seen).toEqual(Array(3).fill({ redirect: "error", limited: true }));
    expect([...pretend.hosts].sort()).toEqual(["api.cloudinary.com", "res.cloudinary.com"]);
  });

  describe("when an upload goes wrong", () => {
    const bytes = png(300, 300);

    it("explains a refused signature without repeating any secret", async () => {
      const { pretend, state } = setup();
      const wrongSecret = new CloudinaryStorage({ ...SETTINGS, apiSecret: "another-secret-123" }, { fetch: pretend.fetch, now: () => state.now });
      const error = await wrongSecret.put("a/b.png", bytes).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CloudinaryError);
      expect((error as Error).message).toMatch(/HTTP 401.*Invalid Signature/);
      for (const secret of [SETTINGS.apiSecret, "another-secret-123"]) expect((error as Error).message).not.toContain(secret);
      expect(pretend.files.size).toBe(0);
    });

    it("explains a wrong API key, a wrong account and a clock that is far off", async () => {
      const { pretend, state } = setup();
      const withSettings = (over: Partial<CloudinarySettings>, now = state.now) => new CloudinaryStorage({ ...SETTINGS, ...over }, { fetch: pretend.fetch, now: () => now });
      await expect(withSettings({ apiKey: "999999" }).put("a/b.png", bytes)).rejects.toThrow(/HTTP 401.*Invalid api_key/);
      await expect(withSettings({ cloudName: "someone-else" }).put("a/b.png", bytes)).rejects.toThrow(/HTTP 401.*Invalid cloud_name/);
      await expect(withSettings({}, state.now - 2 * 3_600_000).put("a/b.png", bytes)).rejects.toThrow(/HTTP 401.*Stale request/);
    });

    it("explains an unreachable or slow Cloudinary", async () => {
      const { storage, pretend } = setup();
      pretend.intercept = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow("Could not reach Cloudinary (ECONNREFUSED)");
      pretend.intercept = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow("Could not reach Cloudinary (it took too long)");
      pretend.intercept = () => new Error("something odd");
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow("Could not reach Cloudinary (something odd)");
    });

    it("explains answers that are not what was expected", async () => {
      const { storage, pretend } = setup();
      pretend.intercept = () => new Response("<html>Bad gateway</html>", { status: 502 });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow(/HTTP 502.*no reason given/);
      pretend.intercept = () => new Response("not json at all", { status: 200 });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow("could not be read");
      pretend.intercept = () => new Response(JSON.stringify({ public_id: "somewhere/else" }), { status: 200 });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow("different name");
      pretend.intercept = () => new Response(JSON.stringify({ error: { message: "Account suspended" } }), { status: 200 });
      await expect(storage.put("a/b.png", bytes)).rejects.toThrow(/Account suspended/);
      pretend.intercept = () => new Response(JSON.stringify({ error: { message: "x".repeat(1000) } }), { status: 400 });
      const long = await storage.put("a/b.png", bytes).catch((e: Error) => e.message);
      expect(String(long).length).toBeLessThan(400);
      pretend.intercept = () => new Response(JSON.stringify({ result: "error" }), { status: 200 });
      await expect(storage.delete("a/b.png")).rejects.toThrow(/could not delete the picture \(error\)/);
    });

    it("lets Cloudinary refuse anything that is not an allowed picture, even if the shop's own check were bypassed", async () => {
      const { storage, pretend } = setup();
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
      await expect(storage.put("2026/12/evil.png", svg)).rejects.toThrow(/HTTP 400.*not allowed/);
      expect(pretend.files.size).toBe(0);
    });
  });
});

describe("the admin panel with pictures on Cloudinary", () => {
  async function shop() {
    const t = await createTestContext({ seed: true });
    const cloud = setup();
    return { ...cloud, ctx: { ...t.ctx, storage: cloud.storage } };
  }

  const productInput = async (ctx: Awaited<ReturnType<typeof shop>>["ctx"], over: Partial<ProductInput> = {}): Promise<ProductInput> => {
    const seeded = (await ctx.db.get("products", "red-flag"))!;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, createdAt, updatedAt, ...rest } = seeded;
    return { ...structuredClone(rest), ...over };
  };

  it("stores an upload on Cloudinary and records the CDN address", async () => {
    const { ctx, pretend, storage } = await shop();
    const r = await saveUpload(ctx, staff, { filename: "red flag.png", bytes: png(900, 1200), alt: "Red Flag roll-on" });
    if (!r.ok) throw new Error(r.error);
    expect(r.media.key).toMatch(/^2026\/12\/[0-9a-f]{18}\.png$/);
    expect(r.media.url).toBe(`${storage.publicBase}${r.media.key}`);
    expect(r.media.url).toMatch(/^https:\/\/res\.cloudinary\.com\/my-cloud\/image\/upload\/baddie\/2026\/12\/[0-9a-f]{18}\.png$/);
    expect([...pretend.files.keys()]).toEqual([`baddie/${r.media.key.replace(/\.png$/, "")}`]);
    expect((await listMedia(ctx.db)).total).toBe(1);
  });

  it("lets a product use that picture, protects it while it is used, and removes it from Cloudinary once it is free", async () => {
    const { ctx, pretend } = await shop();
    const up = await saveUpload(ctx, staff, { filename: "x.png", bytes: png(900, 1200) });
    if (!up.ok) throw new Error(up.error);
    const picture = { src: up.media.url, alt: "Red Flag", w: 900, h: 1200 };
    const saved = await saveProduct(ctx, staff, "red-flag", await productInput(ctx, { image: picture, gallery: [picture] }));
    expect(saved.ok).toBe(true);
    expect(await mediaUsage(ctx.db, up.media)).toHaveLength(1);
    expect(await deleteMedia(ctx, staff, up.media.id)).toMatchObject({ ok: false });
    expect(pretend.files.size).toBe(1);

    expect((await saveProduct(ctx, staff, "red-flag", await productInput(ctx, { image: null, gallery: [] }))).ok).toBe(true);
    expect((await deleteMedia(ctx, staff, up.media.id)).ok).toBe(true);
    expect(pretend.files.size).toBe(0);
    expect((await listMedia(ctx.db)).total).toBe(0);
  });

  it("accepts pictures from the shop's own places and refuses addresses on other sites", async () => {
    const { ctx, storage } = await shop();
    const base = storage.publicBase;
    const accepted = [`${base}2026/12/abc123.png`, `${base}a/b-c_d.webp`, "/media/2026/12/abc123.png"];
    const refused = [
      "https://res.cloudinary.com/other-cloud/image/upload/baddie/2026/12/abc.png", // another account
      "https://res.cloudinary.com/my-cloud/image/upload/other-folder/2026/12/abc.png", // a folder the shop does not use
      "http://res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc.png", // not https
      `${base}2026/12/abc.png?w=100`,
      `${base}2026/12/abc.png#frag`,
      `${base}../other/abc.png`,
      `${base}2026//abc.png`,
      `${base}2026/12/ABC.png`,
      `${base}2026/12/abc.svg`,
      `${base}2026/12/abc`,
      "https://res.cloudinary.com.evil.test/my-cloud/image/upload/baddie/2026/12/abc.png",
      "https://res.cloudinary.com@evil.test/my-cloud/image/upload/baddie/2026/12/abc.png",
      "https://evil.test/res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc.png",
      "//res.cloudinary.com/my-cloud/image/upload/baddie/2026/12/abc.png",
      "https://evil.example/x.png",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "/media/../etc/passwd",
      "/media/2026/12/UPPER.PNG",
      "/products/../secret.png",
      "/other/x.png",
      "/products/red-flag.png", // the site keeps no pictures of its own any more: they all live in the picture storage
      "/images/a/hero_1.jpg",
      "",
    ];
    for (const src of accepted) expect(isShopPicture(src, storage), src).toBe(true);
    for (const src of refused) expect(isShopPicture(src, storage), src).toBe(false);
    // with local storage no Cloudinary address is accepted at all
    expect(isShopPicture(`${base}2026/12/abc123.png`, new MemoryStorage())).toBe(false);
    expect(isShopPicture("/media/2026/12/abc123.png", new MemoryStorage())).toBe(true);

    for (const src of [accepted[0], refused[0], refused[10]]) {
      const result = await saveProduct(ctx, staff, "red-flag", await productInput(ctx, { image: { src, alt: "x", w: 100, h: 100 } }));
      expect(result.ok, src).toBe(src === accepted[0]);
      if (!result.ok) expect(result).toMatchObject({ field: "image" });
    }
    const gallery = await saveProduct(ctx, staff, "red-flag", await productInput(ctx, { gallery: [{ src: refused[0], alt: "x", w: 100, h: 100 }] }));
    expect(gallery).toMatchObject({ ok: false, field: "gallery" });
  });

  it("reports an upload Cloudinary could not take, records nothing, and keeps the reason in the log", async () => {
    const { ctx, pretend } = await shop();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    pretend.intercept = () => new Error("connect ECONNREFUSED");
    const r = await saveUpload(ctx, staff, { filename: "a.png", bytes: png(300, 300) });
    expect(r).toEqual({ ok: false, error: "The picture could not be saved to storage right now. Please try again in a moment." });
    expect((await listMedia(ctx.db)).total).toBe(0);
    expect(log).toHaveBeenCalledWith("[media] could not store a picture", expect.any(CloudinaryError));
    log.mockRestore();
  });

  it("keeps the record when the file cannot be removed, so the same button works again later", async () => {
    const { ctx, pretend } = await shop();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const up = await saveUpload(ctx, staff, { filename: "a.png", bytes: png(300, 300) });
    if (!up.ok) throw new Error(up.error);
    pretend.intercept = (url) => (url.hostname === "api.cloudinary.com" ? new Error("network down") : undefined);
    expect(await deleteMedia(ctx, staff, up.media.id)).toEqual({ ok: false, error: "The picture could not be removed from storage right now. Please try again in a moment." });
    expect(await ctx.db.get("media", up.media.id)).not.toBeNull();
    expect(pretend.files.size).toBe(1);
    pretend.intercept = null;
    expect((await deleteMedia(ctx, staff, up.media.id)).ok).toBe(true);
    expect(pretend.files.size).toBe(0);
    log.mockRestore();
  });

  it("counts a picture that is already gone from Cloudinary as removed", async () => {
    const { ctx, pretend } = await shop();
    const up = await saveUpload(ctx, staff, { filename: "a.png", bytes: png(300, 300) });
    if (!up.ok) throw new Error(up.error);
    pretend.files.clear(); // removed by hand in the Cloudinary dashboard
    expect((await deleteMedia(ctx, staff, up.media.id)).ok).toBe(true);
    expect((await listMedia(ctx.db)).total).toBe(0);
  });

  it("does not leave a file on Cloudinary when the record could not be saved", async () => {
    const { ctx, pretend } = await shop();
    vi.spyOn(ctx.db, "insert").mockRejectedValueOnce(new Error("disk full") as never);
    await expect(saveUpload(ctx, staff, { filename: "a.png", bytes: png(300, 300) })).rejects.toThrow("disk full");
    expect(pretend.files.size).toBe(0);
    vi.restoreAllMocks();
  });
});

describe("choosing the driver", () => {
  it("is chosen by name, with its settings read from the environment it is given", () => {
    const storage = createStorage("cloudinary", "/anywhere", { CLOUDINARY_URL: ONE_LINE });
    expect(storage).toBeInstanceOf(CloudinaryStorage);
    expect(storage.publicBase).toBe("https://res.cloudinary.com/my-cloud/image/upload/baddie/");
    expect(() => createStorage("cloudinary", "/anywhere", {})).toThrow(/STORAGE_DRIVER=cloudinary is not set up/);
    expect(() => createStorage("s3", "/anywhere", {})).toThrow(/Available: local, cloudinary, memory/);
  });

  it("starts with the settings of the real environment when none are passed", () => {
    vi.stubEnv("CLOUDINARY_URL", ONE_LINE);
    try {
      expect(createStorage("cloudinary", "/anywhere").publicBase).toContain("/my-cloud/");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
