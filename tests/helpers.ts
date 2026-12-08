import type { Ctx } from "@/server/context";
import { MemoryMailer } from "@/server/mail";
import { importStarterShop } from "../migration/import";
import { MemoryStorage } from "@/server/storage";
import { databaseForTest } from "./postgres-for-tests";

export interface TestContext {
  ctx: Ctx;
  mailer: MemoryMailer;
  storage: MemoryStorage;
  clock: { now: Date; advance(ms: number): void };
}

/** A complete in-memory shop with a controllable clock (on PostgreSQL when TEST_DB=postgres, see postgres-for-tests.ts). `seed: true` loads the sample catalogue; `jsonbOrder: true` reads records back in PostgreSQL's key order. */
export async function createTestContext(options: { seed?: boolean; now?: string; jsonbOrder?: boolean } = {}): Promise<TestContext> {
  const clock = {
    now: new Date(options.now ?? "2026-12-08T10:00:00.000Z"),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const db = databaseForTest({ jsonbOrder: options.jsonbOrder });
  const mailer = new MemoryMailer();
  const storage = new MemoryStorage();
  const ctx: Ctx = { db, mailer, storage, now: () => new Date(clock.now), siteUrl: "http://shop.test" };
  if (options.seed) await importStarterShop({ db, storage }, { now: clock.now, images: "skip" });
  return { ctx, mailer, storage, clock };
}

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** A strong password that passes the policy, unique per call site. */
export const STRONG = "Tr1cky-Horse-Battery-9";
