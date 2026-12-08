import type { Ctx } from "@/server/context";
import { MemoryDatabase } from "@/server/db/memory";
import { MemoryMailer } from "@/server/mail";
import { seedDatabase } from "@/server/seed";
import { MemoryStorage } from "@/server/storage";

export interface TestContext {
  ctx: Ctx;
  mailer: MemoryMailer;
  storage: MemoryStorage;
  clock: { now: Date; advance(ms: number): void };
}

/** A complete in-memory shop with a controllable clock. `seed: true` loads the sample catalogue. */
export async function createTestContext(options: { seed?: boolean; now?: string } = {}): Promise<TestContext> {
  const clock = {
    now: new Date(options.now ?? "2026-12-08T10:00:00.000Z"),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const db = new MemoryDatabase();
  const mailer = new MemoryMailer();
  const storage = new MemoryStorage();
  const ctx: Ctx = { db, mailer, storage, now: () => new Date(clock.now), siteUrl: "http://shop.test" };
  if (options.seed) await seedDatabase(db, { now: clock.now });
  return { ctx, mailer, storage, clock };
}

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** A strong password that passes the policy, unique per call site. */
export const STRONG = "Tr1cky-Horse-Battery-9";
