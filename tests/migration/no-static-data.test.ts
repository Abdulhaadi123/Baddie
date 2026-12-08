import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/*
 * The shop's data comes from the database and its pictures from the picture storage. These checks keep it that way: if a
 * later change quietly brings a static data file or a picture folder back, one of them fails and says where.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const rel = (file: string) => path.relative(ROOT, file).split(path.sep).join("/");

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const sourceFiles = walk(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f));

describe("nothing static is a source of the shop's data", () => {
  it("no file the running site loads imports from the migration folder", () => {
    const offenders = sourceFiles.filter((f) => /(from\s+|import\s*\(\s*|require\s*\(\s*)["'][^"']*\bmigration\b/.test(readFileSync(f, "utf8"))).map(rel);
    expect(offenders).toEqual([]);
  });

  it("the site has no pictures of its own: there is no /public folder of images", () => {
    const pictures = walk(path.join(ROOT, "public")).filter((f) => /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(f)).map(rel);
    expect(pictures).toEqual([]);
  });

  it("no page or component points at a folder of pictures on the site itself", () => {
    const offenders = sourceFiles.filter((f) => /["'`]\/(products|images)\/[^"'`]*["'`]/.test(readFileSync(f, "utf8"))).map(rel);
    expect(offenders).toEqual([]);
  });

  it("no starter data (products, photos, copy) sits among the site's own modules", () => {
    const forbidden = sourceFiles.filter((f) => /\b(seedProducts|seedFaq|seedPages|seedTestimonials|seedCoupons|seedCollections|seedCategories|STARTER_PHOTOS|starterShop)\b/.test(readFileSync(f, "utf8"))).map(rel);
    expect(forbidden).toEqual([]);
  });

  it("src/data holds only what is code on purpose: the fixed vocabulary, address suggestions and the site's menu structure", () => {
    expect(walk(path.join(ROOT, "src", "data")).map(rel).sort()).toEqual([
      "src/data/catalog/index.ts", // types and two price helpers
      "src/data/catalog/sizes.ts", // the size templates the product form offers
      "src/data/catalog/taxonomy.ts", // families, moods, lines, concentrations: the vocabulary of filters and forms
      "src/data/catalog/types.ts",
      "src/data/geo.ts", // provinces and cities suggested in the address form
      "src/data/nav.ts", // which pages exist and how the menus link to them
    ]);
  });

  it("every product, collection, category, page and picture the shop shows is an import, not a module: migration/ is the only place that holds them", () => {
    const holders = walk(path.join(ROOT, "migration")).map(rel);
    expect(holders).toContain("migration/data/products.ts");
    expect(holders).toContain("migration/images/products/red-flag.png");
    expect(holders.some((f) => f.startsWith("src/"))).toBe(false);
  });
});
