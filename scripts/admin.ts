/**
 * Admin accounts from the command line. This is how the first owner is created and how a locked-out owner gets back in
 * without any email service, because whoever can run it already controls the server.
 *
 *   npm run admin:create                 create an owner (asks for email, name and password)
 *   npm run admin:reset -- ana@x.com     choose a new password for an existing account (also re-enables it)
 *   npm run admin:list                   show every staff account
 *
 * Anything it asks for can also come from the environment: ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD.
 */
import "./load-env";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { getContext } from "@/server/context";
import { createOwner, listStaff, setStaffPasswordByEmail } from "@/server/services/staff";

async function ask(question: string, { hidden = false, fallback }: { hidden?: boolean; fallback?: string } = {}): Promise<string> {
  if (fallback) return fallback;
  if (!process.stdin.isTTY && !hidden) {
    // piped input: read one line
    const rl = createInterface({ input: process.stdin });
    const [line] = await Promise.race([new Promise<string[]>((r) => rl.once("line", (l) => r([l]))), new Promise<string[]>((r) => rl.once("close", () => r([""])))]);
    rl.close();
    return line.trim();
  }
  let muted = false;
  const out = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output: out, terminal: true });
  process.stdout.write(question);
  muted = hidden;
  const answer = await rl.question("");
  rl.close();
  if (hidden) process.stdout.write("\n");
  return answer.trim();
}

async function main() {
  const [command, arg] = process.argv.slice(2);
  const ctx = await getContext();

  if (command === "create") {
    const email = await ask("Email: ", { fallback: process.env.ADMIN_EMAIL });
    const name = await ask("Name: ", { fallback: process.env.ADMIN_NAME });
    const password = await ask("Password (12+ characters): ", { hidden: true, fallback: process.env.ADMIN_PASSWORD });
    const result = await createOwner(ctx, { email, name: name || "Owner", password });
    if (!result.ok) throw new Error(result.error);
    console.log(`Created owner ${result.staff.email}. Sign in at /admin.`);
  } else if (command === "reset") {
    const email = arg || (await ask("Email of the account: ", { fallback: process.env.ADMIN_EMAIL }));
    const password = await ask("New password (12+ characters): ", { hidden: true, fallback: process.env.ADMIN_PASSWORD });
    const result = await setStaffPasswordByEmail(ctx, { email, password });
    if (!result.ok) throw new Error(result.error);
    console.log(`Password changed for ${result.staff.email}. They have been signed out everywhere.`);
  } else if (command === "list") {
    const staff = await listStaff(ctx);
    if (!staff.length) console.log("No staff accounts yet. Run: npm run admin:create");
    for (const s of staff) console.log(`${s.email.padEnd(34)} ${s.role.padEnd(8)} ${s.disabled ? "DISABLED" : "active  "} last sign-in: ${s.lastLoginAt ?? "never"}`);
  } else {
    console.log("Usage: npm run admin:create | admin:reset -- <email> | admin:list");
    process.exitCode = 1;
  }
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error) => {
    console.error(`\n${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
);
