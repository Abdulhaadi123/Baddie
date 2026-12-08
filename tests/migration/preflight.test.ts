import { describe, expect, it } from "vitest";
import { deploymentProblems } from "../../migration/preflight";

const GOOD = {
  DB_DRIVER: "postgres",
  DATABASE_URL: "postgresql://postgres.abcdefgh:pa55word@aws-0-ap-south-1.pooler.supabase.com:6543/postgres",
  STORAGE_DRIVER: "cloudinary",
  CLOUDINARY_URL: "cloudinary://123456789012345:abcDEF_ghi-JKL123@my-cloud",
  AUTH_SECRET: "x".repeat(48),
};

describe("what a live deployment needs", () => {
  it("finds nothing wrong with a complete set of settings", () => {
    expect(deploymentProblems(GOOD)).toEqual([]);
    // the names Vercel's Supabase integration and the Supabase dashboard use work too
    expect(deploymentProblems({ ...GOOD, DB_DRIVER: "supabase", DATABASE_URL: undefined, POSTGRES_URL: GOOD.DATABASE_URL })).toEqual([]);
    expect(deploymentProblems({ ...GOOD, CLOUDINARY_URL: undefined, CLOUDINARY_CLOUD_NAME: "my-cloud", CLOUDINARY_API_KEY: "123456", CLOUDINARY_API_SECRET: "abcdefgh12" })).toEqual([]);
  });

  it("accepts the address Vercel's Supabase integration provides (POSTGRES_URL with sslmode and a pooler marker)", () => {
    const vercel = "postgres://postgres.abcdefgh:pa55word@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";
    expect(deploymentProblems({ ...GOOD, DATABASE_URL: undefined, POSTGRES_URL: vercel })).toEqual([]);
    expect(deploymentProblems({ ...GOOD, DATABASE_URL: vercel })).toEqual([]);
    // the other names the integration sets are not needed
    expect(deploymentProblems({ ...GOOD, DATABASE_URL: undefined, POSTGRES_URL: vercel, POSTGRES_URL_NON_POOLING: vercel, SUPABASE_URL: "https://abcdefgh.supabase.co" })).toEqual([]);
  });

  it("accepts the same address under the prefix Vercel adds when a database is connected (STORAGE_POSTGRES_URL)", () => {
    const vercel = "postgres://postgres.abcdefgh:pa55word@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";
    const prefixed = { STORAGE_POSTGRES_URL: vercel, STORAGE_POSTGRES_URL_NON_POOLING: "postgres://postgres:pa55word@db.abcdefgh.supabase.co:5432/postgres", STORAGE_SUPABASE_URL: "https://abcdefgh.supabase.co" };
    expect(deploymentProblems({ ...GOOD, DATABASE_URL: undefined, ...prefixed })).toEqual([]);
    // only the direct variant present: still "no database address", never a quiet pick of the wrong one
    expect(deploymentProblems({ ...GOOD, DATABASE_URL: undefined, STORAGE_POSTGRES_URL_NON_POOLING: prefixed.STORAGE_POSTGRES_URL_NON_POOLING }).join(" ")).toMatch(/needs DATABASE_URL/);
  });

  it("lists every problem at once when nothing is set, naming each setting", () => {
    const problems = deploymentProblems({});
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/DB_DRIVER is not set.*DB_DRIVER=postgres.*DATABASE_URL/);
    expect(problems[1]).toMatch(/STORAGE_DRIVER is not set.*STORAGE_DRIVER=cloudinary.*CLOUDINARY_URL/);
    expect(problems[2]).toMatch(/AUTH_SECRET.*32 characters.*openssl rand -base64 48/);
  });

  it("refuses the local file database and local uploads, which Vercel would lose", () => {
    const problems = deploymentProblems({ ...GOOD, DB_DRIVER: "file", STORAGE_DRIVER: "local" });
    expect(problems.some((p) => p.includes('DB_DRIVER is "file"'))).toBe(true);
    expect(problems.some((p) => p.includes('STORAGE_DRIVER is "local"'))).toBe(true);
    expect(deploymentProblems({ ...GOOD, DB_DRIVER: "memory" })).toHaveLength(1);
  });

  it("explains a database address that still has the dashboard's placeholder, or none at all", () => {
    const placeholder = deploymentProblems({ ...GOOD, DATABASE_URL: "postgresql://postgres.abcdefgh:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres" });
    expect(placeholder).toHaveLength(1);
    expect(placeholder[0]).toContain("[YOUR-PASSWORD]");
    const missing = deploymentProblems({ ...GOOD, DATABASE_URL: undefined });
    expect(missing[0]).toMatch(/DATABASE_URL/);
  });

  it("names the damaged Cloudinary setting and never repeats a secret", () => {
    const problems = deploymentProblems({ ...GOOD, CLOUDINARY_URL: "cloudinary://123456789012345:short@my-cloud" });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("CLOUDINARY_API_SECRET");
    expect(problems.join()).not.toContain("short@");
    expect(deploymentProblems({ ...GOOD, AUTH_SECRET: "too-short" })[0]).toContain("AUTH_SECRET");
  });
});
