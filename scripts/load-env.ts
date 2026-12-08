/**
 * Reads `.env.local` and `.env` from the project folder into the environment, the way Next.js does for the server, so a
 * command run from the terminal sees the same settings as the shop. Variables that are already set win.
 */
import { existsSync } from "node:fs";
import path from "node:path";

for (const name of [".env.local", ".env"]) {
  const file = path.join(process.cwd(), name);
  if (existsSync(file)) process.loadEnvFile(file);
}
