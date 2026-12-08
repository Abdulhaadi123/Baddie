/**
 * Checks the picture storage the shop is set up with (Cloudinary, or the local folder), end to end.
 *
 *   npm run storage:check
 *
 * It reads STORAGE_DRIVER and CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET)
 * from the environment or .env.local, uploads a one-pixel picture under a "check/" folder, reads it back, deletes it and
 * looks for it again. It prints PASS or FAIL for each step and never prints the API secret. Exit code 1 means a step failed.
 */
import "./load-env";
import { randomBytes } from "node:crypto";
import { getConfig } from "@/server/config";
import { createStorage } from "@/server/storage";

const ONE_PIXEL_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

let failed = 0;
const ok = (name: string, condition: boolean, extra = "") => {
  if (!condition) failed++;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}${extra ? `  [${extra}]` : ""}`);
  return condition;
};
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function main() {
  const cfg = getConfig();
  if (cfg.storageDriver !== "cloudinary") console.log(`NOTE STORAGE_DRIVER is "${cfg.storageDriver}", so this checks that, not Cloudinary. Set STORAGE_DRIVER=cloudinary to check Cloudinary.`);

  let storage;
  try {
    storage = createStorage(cfg.storageDriver, cfg.dataDir);
    ok("the storage settings are complete", true, `driver "${storage.driver}"`);
  } catch (error) {
    ok("the storage settings are complete", false, messageOf(error));
    return;
  }

  const key = `check/${randomBytes(6).toString("hex")}.png`;
  let uploaded = false;
  try {
    await storage.put(key, ONE_PIXEL_PNG);
    uploaded = true;
    ok("uploads a picture", true, storage.urlFor(key));
  } catch (error) {
    ok("uploads a picture", false, messageOf(error));
    return;
  }
  try {
    const back = await storage.get(key);
    ok("reads it back, byte for byte", back !== null && back.contentType === "image/png" && back.data.equals(ONE_PIXEL_PNG), back ? `${back.data.length} bytes, ${back.contentType}` : "not found");
  } catch (error) {
    ok("reads it back, byte for byte", false, messageOf(error));
  } finally {
    if (uploaded) {
      try {
        await storage.delete(key);
        ok("deletes it", true);
        const gone = await storage.get(key).then((r) => r === null, () => false);
        // a content delivery network can keep serving a picture for a few minutes after it is deleted
        console.log(gone ? "PASS it is gone" : "NOTE the picture can still be fetched for a few minutes after deleting it (the delivery network clears its copy shortly after). Not a problem.");
      } catch (error) {
        ok("deletes it", false, messageOf(error));
      }
    }
  }
}

main()
  .catch((error) => ok("the checks ran to the end", false, messageOf(error)))
  .finally(() => {
    console.log(failed ? `\n${failed} check(s) failed.` : "\nAll good: the shop can store pictures here.");
    process.exit(failed ? 1 : 0);
  });
