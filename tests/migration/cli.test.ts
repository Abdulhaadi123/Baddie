import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

/* The command itself, run as a separate process the way a person (or Vercel's build) runs it. */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const temp: string[] = [];
afterAll(() => temp.forEach((d) => rmSync(d, { recursive: true, force: true })));
const dataDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "baddie-cli-"));
  temp.push(dir);
  return dir;
};

function migrate(args: string[], env: Record<string, string>) {
  const run = spawnSync(path.join(ROOT, "node_modules", ".bin", "tsx"), ["--conditions", "react-server", "scripts/migrate.ts", ...args], {
    cwd: ROOT,
    // a clean environment: nothing from the machine running the tests leaks into the command
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
    timeout: 90_000,
  });
  return { status: run.status, out: run.stdout, err: run.stderr };
}

const GOOD_LIVE = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  DB_DRIVER: "postgres",
  DATABASE_URL: "postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  STORAGE_DRIVER: "cloudinary",
  CLOUDINARY_URL: "cloudinary://123456789012345:abcDEF_ghi-JKL123@my-cloud",
  AUTH_SECRET: "x".repeat(48),
};

describe("npm run migrate", () => {
  it("--on-build does nothing at all outside Vercel", () => {
    const dir = dataDir();
    const run = migrate(["--on-build"], { BADDIE_DATA_DIR: dir });
    expect(run).toMatchObject({ status: 0, out: "", err: "" });
    expect(readdirSync(dir)).toEqual([]);
  });

  it("--on-build leaves the database alone on a Vercel preview build", () => {
    const dir = dataDir();
    const run = migrate(["--on-build"], { BADDIE_DATA_DIR: dir, VERCEL: "1", VERCEL_ENV: "preview" });
    expect(run.status).toBe(0);
    expect(run.out).toMatch(/Preview build/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("--on-build stops a production build whose settings are incomplete, and says how to fix it and that the site stays online", () => {
    const run = migrate(["--on-build"], { VERCEL: "1", VERCEL_ENV: "production" });
    expect(run.status).toBe(1);
    for (const word of ["DB_DRIVER", "STORAGE_DRIVER", "AUTH_SECRET", "Environment Variables", "keeps running"]) expect(run.err, word).toContain(word);
  });

  it("--on-build stops on the dashboard's password placeholder before it tries to connect", () => {
    const run = migrate(["--on-build"], GOOD_LIVE);
    expect(run.status).toBe(1);
    expect(run.err).toContain("[YOUR-PASSWORD]");
    expect(run.err).not.toMatch(/ECONNREFUSED|ENOTFOUND|timeout/i);
  });

  it("--auto never touches a hosted database by itself", () => {
    const run = migrate(["--auto"], { DB_DRIVER: "postgres", DATABASE_URL: "postgresql://u:p@127.0.0.1:1/none", BADDIE_DATA_DIR: dataDir() });
    expect(run).toMatchObject({ status: 0, out: "", err: "" });
  });

  it("fills a new local shop (database file and uploads), and a second run has nothing to do", () => {
    const dir = dataDir();
    const first = migrate(["--auto"], { BADDIE_DATA_DIR: dir });
    expect(first.status, first.err).toBe(0);
    expect(first.out).toMatch(/Imported the starter shop: \d+ products/);
    expect(first.out).toMatch(/\d+ pictures were uploaded/);
    const db = readFileSync(path.join(dir, "db.json"), "utf8");
    expect(db).toContain('"red-flag"');
    expect(db).toContain("/media/products/red-flag.png");
    expect(db).not.toMatch(/"\/(products|images)\//);
    expect(existsSync(path.join(dir, "uploads", "products", "red-flag.png"))).toBe(true);
    expect(existsSync(path.join(dir, "uploads", "site", "box-in-hands.jpg"))).toBe(true);

    const second = migrate([], { BADDIE_DATA_DIR: dir });
    expect(second.status).toBe(0);
    expect(second.out).toMatch(/Nothing to do: this shop already has its data/);
  });

  it("--dry-run reports the plan and changes nothing", () => {
    const dir = dataDir();
    const dry = migrate(["--dry-run"], { BADDIE_DATA_DIR: dir });
    expect(dry.status, dry.err).toBe(0);
    expect(dry.out).toMatch(/Dry run/);
    expect(dry.out).toMatch(/imported the starter shop/i);
    expect(existsSync(path.join(dir, "uploads"))).toBe(false);
    expect(migrate([], { BADDIE_DATA_DIR: dir }).out).toMatch(/Imported the starter shop/);
  });
});
