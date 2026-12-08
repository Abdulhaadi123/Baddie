import { describe, expect, it } from "vitest";
import { burnPasswordTime, hashPassword, MIN_CUSTOMER_PASSWORD, MIN_STAFF_PASSWORD, needsRehash, setPasswordCostForTests, validatePassword, verifyPassword } from "@/server/auth/password";
import { LIMITS, clearLimit, consume, isLocked, recordFailure } from "@/server/auth/rate-limit";
import { can, PERMISSIONS } from "@/server/auth/rbac";
import { createSession, listSessions, purgeExpired, resolveSession, revokeAllSessions, revokeSessionByToken, SESSION_POLICY } from "@/server/auth/session";
import { orderViewToken, randomToken, safeEqual, sha256Hex, verifyOrderViewToken } from "@/server/auth/tokens";
import { createTestContext, DAY, HOUR, MINUTE } from "../helpers";

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword("correct horse battery staple");
    const b = await hashPassword("correct horse battery staple");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", a)).toBe(true);
    expect(await verifyPassword("correct horse battery stapl", a)).toBe(false);
    expect(await verifyPassword("", a)).toBe(false);
  });

  it("treats visually identical unicode as the same password (NFKC)", async () => {
    const h = await hashPassword("café-password-1");
    expect(await verifyPassword("café-password-1", h)).toBe(true);
  });

  it("never throws on a malformed stored hash and rejects it", async () => {
    for (const bad of ["", "plain", "scrypt$1$2$3", "scrypt$abc$8$1$AA$AA", "scrypt$1000$8$1$AA$AA", "bcrypt$10$x$y$z$w", "scrypt$1024$8$1$$"]) {
      expect(await verifyPassword("x", bad)).toBe(false);
    }
  });

  it("rejects absurdly long passwords without hashing them", async () => {
    await expect(hashPassword("x".repeat(201))).rejects.toThrow();
    expect(await verifyPassword("x".repeat(5000), await hashPassword("short-one-123"))).toBe(false);
  });

  it("asks for a rehash when the stored cost is weaker than the current one", async () => {
    const weak = await hashPassword("some-password-123");
    expect(needsRehash(weak)).toBe(false);
    setPasswordCostForTests({ N: 2048, r: 8, p: 1 });
    expect(needsRehash(weak)).toBe(true);
    expect(await verifyPassword("some-password-123", weak)).toBe(true); // still verifies with its own parameters
    setPasswordCostForTests({ N: 1024, r: 8, p: 1 });
  });

  it("burnPasswordTime works for unknown accounts", async () => {
    await expect(burnPasswordTime("anything")).resolves.toBeUndefined();
  });

  it("enforces the password policy", () => {
    expect(validatePassword("short", { min: MIN_STAFF_PASSWORD })).toMatch(/at least 12/);
    expect(validatePassword("password123", { min: 8 })).toMatch(/too easy/);
    expect(validatePassword("aaaaaaaaaaaaaaaa", { min: 8 })).toMatch(/too easy/);
    expect(validatePassword("ana.khan-2026-ok", { min: 12, email: "ana.khan@baddie.pk" })).toMatch(/email/);
    expect(validatePassword("Tr1cky-Horse-Battery-9", { min: MIN_STAFF_PASSWORD, email: "ana@baddie.pk" })).toBeNull();
    expect(validatePassword("Tr1cky-Horse", { min: MIN_CUSTOMER_PASSWORD })).toBeNull();
    expect(validatePassword("x".repeat(300), { min: 8 })).toMatch(/at most/);
  });
});

describe("tokens", () => {
  it("generates unique url-safe tokens and stable hashes", () => {
    const a = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(a);
    expect(sha256Hex("x")).toHaveLength(64);
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("order view tokens only open the order they were made for", () => {
    const t = orderViewToken("ord_1");
    expect(verifyOrderViewToken("ord_1", t)).toBe(true);
    expect(verifyOrderViewToken("ord_2", t)).toBe(false);
    expect(verifyOrderViewToken("ord_1", t.slice(0, -1) + "x")).toBe(false);
    expect(verifyOrderViewToken("ord_1", "")).toBe(false);
  });
});

describe("sessions", () => {
  it("stores only the hash of the token", async () => {
    const { ctx } = await createTestContext();
    const { token, session } = await createSession(ctx, { kind: "staff", subjectId: "s1", ip: "1.2.3.4", userAgent: "UA" });
    const stored = JSON.stringify(await ctx.db.find("sessions"));
    expect(stored).not.toContain(token);
    expect(session.tokenHash).toBe(sha256Hex(token));
    expect((await resolveSession(ctx, "staff", token))?.subjectId).toBe("s1");
  });

  it("is bound to its kind: a customer cookie never works as a staff session", async () => {
    const { ctx } = await createTestContext();
    const { token } = await createSession(ctx, { kind: "customer", subjectId: "c1" });
    expect(await resolveSession(ctx, "staff", token)).toBeNull();
    expect(await resolveSession(ctx, "customer", token)).not.toBeNull();
  });

  it("rejects garbage, empty and wrong tokens", async () => {
    const { ctx } = await createTestContext();
    await createSession(ctx, { kind: "staff", subjectId: "s1" });
    for (const t of [undefined, null, "", "short", "x".repeat(300), randomToken()]) expect(await resolveSession(ctx, "staff", t)).toBeNull();
  });

  it("ends after the idle time and slides while the person is active", async () => {
    const { ctx, clock } = await createTestContext();
    const { token } = await createSession(ctx, { kind: "staff", subjectId: "s1" });
    clock.advance(SESSION_POLICY.staff.idleMs - MINUTE);
    expect(await resolveSession(ctx, "staff", token)).not.toBeNull(); // activity extends it
    clock.advance(SESSION_POLICY.staff.idleMs - MINUTE);
    expect(await resolveSession(ctx, "staff", token)).not.toBeNull();
    clock.advance(SESSION_POLICY.staff.idleMs + MINUTE);
    expect(await resolveSession(ctx, "staff", token)).toBeNull();
    expect(await ctx.db.count("sessions")).toBe(0); // the expired row is removed
  });

  it("ends at the absolute limit however active the person is", async () => {
    const { ctx, clock } = await createTestContext();
    const { token } = await createSession(ctx, { kind: "staff", subjectId: "s1" });
    for (let i = 0; i < 6; i++) {
      clock.advance(SESSION_POLICY.staff.idleMs - MINUTE);
      expect(await resolveSession(ctx, "staff", token)).not.toBeNull();
    }
    clock.advance(DAY * 2);
    expect(await resolveSession(ctx, "staff", token)).toBeNull();
  });

  it("revokes one session, or all but the current one", async () => {
    const { ctx } = await createTestContext();
    const a = await createSession(ctx, { kind: "staff", subjectId: "s1" });
    const b = await createSession(ctx, { kind: "staff", subjectId: "s1" });
    const other = await createSession(ctx, { kind: "staff", subjectId: "s2" });
    expect(await revokeAllSessions(ctx, "staff", "s1", a.session.id)).toBe(1);
    expect(await resolveSession(ctx, "staff", a.token)).not.toBeNull();
    expect(await resolveSession(ctx, "staff", b.token)).toBeNull();
    expect(await resolveSession(ctx, "staff", other.token)).not.toBeNull();
    await revokeSessionByToken(ctx, a.token);
    expect(await resolveSession(ctx, "staff", a.token)).toBeNull();
  });

  it("keeps only the newest sessions per person", async () => {
    const { ctx, clock } = await createTestContext();
    const tokens: string[] = [];
    for (let i = 0; i < SESSION_POLICY.staff.max + 3; i++) {
      tokens.push((await createSession(ctx, { kind: "staff", subjectId: "s1" })).token);
      clock.advance(1000);
    }
    expect((await listSessions(ctx, "staff", "s1")).length).toBe(SESSION_POLICY.staff.max);
    expect(await resolveSession(ctx, "staff", tokens[0])).toBeNull();
    expect(await resolveSession(ctx, "staff", tokens.at(-1))).not.toBeNull();
  });

  it("purgeExpired removes dead sessions and tokens", async () => {
    const { ctx, clock } = await createTestContext();
    await createSession(ctx, { kind: "staff", subjectId: "s1" });
    clock.advance(SESSION_POLICY.staff.absoluteMs + HOUR);
    await purgeExpired(ctx);
    expect(await ctx.db.count("sessions")).toBe(0);
  });
});

describe("rate limiting", () => {
  const rule = { limit: 3, windowMs: 10 * MINUTE, lockMs: 30 * MINUTE };

  it("locks after the limit of failures and unlocks after the lock time", async () => {
    const { ctx, clock } = await createTestContext();
    expect((await isLocked(ctx, "k")).allowed).toBe(true);
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
    const third = await recordFailure(ctx, "k", rule);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThan(29 * 60);
    expect((await isLocked(ctx, "k")).allowed).toBe(false);
    clock.advance(31 * MINUTE);
    expect((await isLocked(ctx, "k")).allowed).toBe(true);
  });

  it("failures outside the window start a fresh count", async () => {
    const { ctx, clock } = await createTestContext();
    await recordFailure(ctx, "k", rule);
    await recordFailure(ctx, "k", rule);
    clock.advance(11 * MINUTE);
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
  });

  it("a success clears the count", async () => {
    const { ctx } = await createTestContext();
    await recordFailure(ctx, "k", rule);
    await recordFailure(ctx, "k", rule);
    await clearLimit(ctx, "k");
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
    expect((await recordFailure(ctx, "k", rule)).allowed).toBe(true);
  });

  it("keys are independent", async () => {
    const { ctx } = await createTestContext();
    for (let i = 0; i < 3; i++) await recordFailure(ctx, "a", rule);
    expect((await isLocked(ctx, "a")).allowed).toBe(false);
    expect((await isLocked(ctx, "b")).allowed).toBe(true);
  });

  it("consume allows `limit` requests per window, then blocks until the window ends", async () => {
    const { ctx, clock } = await createTestContext();
    const r = { limit: 2, windowMs: HOUR };
    expect((await consume(ctx, "c", r)).allowed).toBe(true);
    expect((await consume(ctx, "c", r)).allowed).toBe(true);
    const blocked = await consume(ctx, "c", r);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeLessThanOrEqual(3600);
    clock.advance(HOUR + MINUTE);
    expect((await consume(ctx, "c", r)).allowed).toBe(true);
  });

  it("is atomic under concurrency", async () => {
    const { ctx } = await createTestContext();
    const results = await Promise.all(Array.from({ length: 20 }, () => consume(ctx, "burst", { limit: 5, windowMs: HOUR })));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it("has sensible built-in rules", () => {
    expect(LIMITS.loginByEmail.limit).toBeLessThanOrEqual(10);
    expect(LIMITS.contactByIp.limit).toBeLessThanOrEqual(10);
  });
});

describe("roles and permissions", () => {
  it("owners can do everything", () => {
    for (const p of PERMISSIONS) expect(can("owner", p)).toBe(true);
  });
  it("managers run the shop but cannot touch settings, staff, the audit log or the outbox", () => {
    expect(can("manager", "products:write")).toBe(true);
    expect(can("manager", "orders:cancel")).toBe(true);
    for (const p of ["settings:write", "staff:manage", "audit:view", "outbox:view"] as const) expect(can("manager", p)).toBe(false);
  });
  it("support can read and update orders and answer messages, nothing destructive", () => {
    expect(can("support", "orders:view")).toBe(true);
    expect(can("support", "orders:update")).toBe(true);
    expect(can("support", "messages:manage")).toBe(true);
    for (const p of ["orders:cancel", "orders:payment", "products:write", "products:delete", "inventory:adjust", "coupons:manage", "content:write", "settings:write", "staff:manage"] as const) {
      expect(can("support", p)).toBe(false);
    }
  });
});
