import { describe, expect, it } from "vitest";
import { PHOTO_SLOTS } from "@/lib/store-settings";
import { deleteMedia, mediaUsage, saveUpload } from "@/server/services/admin/media";
import { updateSettings } from "@/server/services/admin/settings";
import { loadSettings, toPublicSettings } from "@/server/services/catalog";
import type { Actor } from "@/server/services/audit";
import { createTestContext } from "../helpers";
import { png } from "../pretend-cloudinary";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "owner" };

async function shopWithUpload() {
  const t = await createTestContext({ seed: true });
  const up = await saveUpload(t.ctx, staff, { filename: "boxes.png", bytes: png(600, 800), alt: "Boxes" });
  if (!up.ok) throw new Error(up.error);
  const photo = { src: up.media.url, alt: "Two black boxes", w: 600, h: 800 };
  return { ...t, media: up.media, photo };
}

describe("site photos in the settings", () => {
  it("a shop imported with the sample data has a photo for every place, and visitors can see them", async () => {
    const { ctx } = await createTestContext({ seed: true });
    const settings = await loadSettings(ctx.db);
    expect(Object.keys(settings.photos).sort()).toEqual([...PHOTO_SLOTS].sort());
    expect(toPublicSettings(settings).photos.boxesTall?.src).toMatch(/^\/media\/site\//);
  });

  it("settings saved before photos existed read as having none, rather than failing", async () => {
    const { ctx } = await createTestContext({ seed: true });
    const { photos: _photos, ...older } = (await ctx.db.get("settings", "store"))!; // eslint-disable-line @typescript-eslint/no-unused-vars
    await ctx.db.upsert("settings", older as never);
    expect((await ctx.db.get("settings", "store"))).not.toHaveProperty("photos");
    expect((await loadSettings(ctx.db)).photos).toEqual({});
    // a record that carries the key with nothing in it (some adapters keep it) reads the same way
    await ctx.db.upsert("settings", { ...older, photos: undefined } as never);
    expect((await loadSettings(ctx.db)).photos).toEqual({});
  });

  it("an owner can choose an uploaded picture for a place, and the change is audited by name only", async () => {
    const { ctx, photo } = await shopWithUpload();
    const result = await updateSettings(ctx, staff, { photos: { boxesTall: photo } });
    expect(result.ok).toBe(true);
    expect((await loadSettings(ctx.db)).photos).toEqual({ boxesTall: photo });
    const audit = (await ctx.db.find("audit")).find((a) => a.action === "settings.update");
    expect(audit?.summary).toBe("Changed photos");
    expect(JSON.stringify(audit)).not.toContain(photo.src);
  });

  it("a place can be emptied, which leaves it out of the page", async () => {
    const { ctx } = await shopWithUpload();
    expect((await updateSettings(ctx, staff, { photos: {} })).ok).toBe(true);
    expect((await loadSettings(ctx.db)).photos).toEqual({});
  });

  it("refuses an address on another site, a file path of the site itself, an unknown place and a broken entry", async () => {
    const { ctx, photo } = await shopWithUpload();
    const bad = [
      { boxesTall: { ...photo, src: "https://evil.example/x.png" } },
      { boxesTall: { ...photo, src: "/products/red-flag.png" } },
      { boxesTall: { ...photo, src: "javascript:alert(1)" } },
      { elsewhere: photo },
      { boxesTall: { ...photo, alt: "x".repeat(201) } },
      { boxesTall: { ...photo, w: 0 } },
      { boxesTall: { ...photo, src: "" } },
    ];
    for (const photos of bad) {
      const result = await updateSettings(ctx, staff, { photos: photos as never });
      expect(result.ok, JSON.stringify(photos)).toBe(false);
      if (!result.ok) expect(result.field).toBe("photos");
    }
    expect(Object.keys((await loadSettings(ctx.db)).photos)).toHaveLength(PHOTO_SLOTS.length); // still the imported ones
  });

  it("a picture a site photo uses cannot be deleted from the library until another is chosen", async () => {
    const { ctx, media, photo } = await shopWithUpload();
    await updateSettings(ctx, staff, { photos: { vialInHands: photo } });
    expect(await mediaUsage(ctx.db, media)).toEqual(["Site photos"]);
    const refused = await deleteMedia(ctx, staff, media.id);
    expect(refused.ok).toBe(false);
    await updateSettings(ctx, staff, { photos: {} });
    expect((await deleteMedia(ctx, staff, media.id)).ok).toBe(true);
  });
});
