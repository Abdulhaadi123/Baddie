/**
 * npm run migrate: gives a new database its starting content and puts the pictures in the picture storage.
 *
 *   npm run migrate                  into the database and storage that .env.local / the environment point at
 *   npm run migrate -- --dry-run     check everything and say what would happen, change nothing
 *
 * It fills an EMPTY shop only (a shop that has content is never written to, so edits are safe) and is safe to run again.
 * See migration/import.ts for the rules. Two switches are used by package.json, not by hand:
 *   --on-build   the production build on Vercel (does nothing anywhere else, and skips preview builds)
 *   --auto       `npm run dev` (does nothing unless the database is the local file one)
 */
import "./load-env";
import { getConfig } from "@/server/config";
import { importStarterShop, type ImportReport } from "../migration/import";
import { deploymentProblems } from "../migration/preflight";

const args = new Set(process.argv.slice(2));
const say = (line: string) => console.log(`[migrate] ${line}`);

function describe(r: ImportReport): string[] {
  const n = r.records;
  const dry = r.dryRun ? "Would have " : "";
  if (r.outcome === "already-imported") return ["Nothing to do: this shop already has its data."];
  if (r.outcome === "imported") {
    return [
      `${dry || ""}${r.dryRun ? "imported" : "Imported"} the starter shop: ${n.products} products, ${n.collections} collections, ${n.categories} categories, ${n.coupons} coupons, ${n.faq} FAQ answers, ${n.testimonials} testimonials, ${n.pages} policy pages and the settings.`,
      `${r.pictures} pictures ${r.dryRun ? "are ready to upload" : "were uploaded"}.`,
    ];
  }
  const parts = [r.repairedProducts ? `${r.repairedProducts} products now use pictures from storage` : "", r.sitePhotosAdded ? "the site photos were added" : ""].filter(Boolean);
  return [`${dry}${r.dryRun ? "repaired" : "Repaired"} an older shop: ${parts.join(" and ")} (${r.pictures} pictures ${r.dryRun ? "to upload" : "uploaded"}).`];
}

async function main(): Promise<void> {
  const onBuild = args.has("--on-build");
  if (onBuild) {
    // a build on a laptop or in CI has nothing to migrate; only Vercel's production build does
    if (!process.env.VERCEL) return;
    if (process.env.VERCEL_ENV !== "production" && process.env.MIGRATE_ON_BUILD !== "1") {
      say("Preview build: leaving the database alone. The production build does the import.");
      return;
    }
    const problems = deploymentProblems(process.env);
    if (problems.length) {
      console.error(`\n[migrate] This deployment is not set up yet:\n${problems.map((p, i) => `  ${i + 1}. ${p}`).join("\n")}\n`);
      console.error("[migrate] Fix these under Project, Settings, Environment Variables in Vercel, then redeploy. The version of the site that is online now keeps running.\n");
      process.exit(1);
    }
  }

  const config = getConfig();
  // `npm run dev` should just work on the local file database, and must never touch a hosted one by itself
  if (args.has("--auto") && config.dbDriver !== "file") return;

  const { getContext } = await import("@/server/context");
  const ctx = await getContext();
  const dryRun = args.has("--dry-run");
  say(`Database: ${config.dbDriver}. Pictures: ${config.storageDriver}.${dryRun ? " Dry run: nothing will be changed." : ""}`);
  const report = await importStarterShop(ctx, { dryRun, whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "", log: say });
  for (const line of describe(report)) say(line);
  if (onBuild && report.outcome !== "repaired") {
    const staff = await ctx.db.count("staff");
    if (staff === 0) say("Heads up: there is no owner account yet. Set ADMIN_EMAIL and ADMIN_PASSWORD in Vercel to create the first one.");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(`\n[migrate] FAILED: ${error instanceof Error ? error.message : String(error)}`);
    if (args.has("--on-build")) console.error("[migrate] The build stops here, so the version of the site that is online now keeps running. Fix the problem above and redeploy.\n");
    process.exit(1);
  });
