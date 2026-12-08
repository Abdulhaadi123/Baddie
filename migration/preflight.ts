import { readPostgresSettings, type Env } from "@/server/db/postgres-config";
import { readCloudinaryConfig } from "@/server/storage/cloudinary";

const reason = (error: unknown) => (error instanceof Error ? error.message : "unknown problem");

/**
 * What is wrong with the settings a LIVE deployment needs, every problem at once and worded for the person fixing them in
 * Vercel (Project, Settings, Environment Variables). Run before the build imports anything: when it finds a problem the
 * build stops, and the version of the site that is already online keeps running.
 *
 * A live shop cannot use the local file database or local uploads, because Vercel's disk is read-only and is wiped between
 * deployments: the data would vanish. It needs PostgreSQL (Supabase) and Cloudinary.
 */
export function deploymentProblems(env: Env): string[] {
  const problems: string[] = [];

  const db = (env.DB_DRIVER ?? "").trim().toLowerCase();
  if (db !== "postgres" && db !== "supabase") {
    problems.push(`DB_DRIVER is ${env.DB_DRIVER ? `"${env.DB_DRIVER}"` : "not set"}. A live shop needs DB_DRIVER=postgres, with the database address in DATABASE_URL (or POSTGRES_URL).`);
  } else {
    try {
      readPostgresSettings(env);
    } catch (error) {
      problems.push(reason(error));
    }
  }

  const storage = (env.STORAGE_DRIVER ?? "").trim().toLowerCase();
  if (storage !== "cloudinary") {
    problems.push(`STORAGE_DRIVER is ${env.STORAGE_DRIVER ? `"${env.STORAGE_DRIVER}"` : "not set"}. A live shop needs STORAGE_DRIVER=cloudinary, with CLOUDINARY_URL from the Cloudinary dashboard.`);
  } else {
    try {
      readCloudinaryConfig(env);
    } catch (error) {
      problems.push(reason(error));
    }
  }

  if ((env.AUTH_SECRET ?? "").length < 32) problems.push("AUTH_SECRET is missing or shorter than 32 characters. Generate one with: openssl rand -base64 48");
  return problems;
}
