import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthSecret, getConfig } from "@/server/config";
import { MemoryDatabase } from "@/server/db/memory";
import { MemoryMailer, OutboxMailer, createMailer, type Mail } from "@/server/mail";

const mail = (n: number | string, extra: Partial<Mail> = {}): Mail => ({ to: "a@b.test", subject: `Mail ${n}`, text: `Body ${n}`, kind: "test", ...extra });
const secondsFrom = (start: string) => {
  let i = 0;
  const t0 = new Date(start).getTime();
  return () => new Date(t0 + i++ * 1000);
};

describe("the outbox mailer", () => {
  it("records each message with its own id and the time it was sent", async () => {
    const db = new MemoryDatabase();
    const mailer = new OutboxMailer(db, () => new Date("2026-12-08T10:00:00.000Z"));
    await mailer.send({ to: "sara@example.com", subject: "Reset your password", text: "Open the link.", kind: "password-reset" });
    await mailer.send(mail(2));
    const stored = await db.find("outbox");
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({ to: "sara@example.com", subject: "Reset your password", text: "Open the link.", kind: "password-reset", at: "2026-12-08T10:00:00.000Z" });
    expect(stored[0].id).toMatch(/^mail_[\w-]{12}$/);
    expect(new Set(stored.map((m) => m.id)).size).toBe(2);
    expect(mailer.driver).toBe("outbox");
  });

  it("says it does not deliver, so the shop never tells anyone an email was sent", () => {
    expect(new OutboxMailer(new MemoryDatabase()).delivers).toBe(false);
    expect(new MemoryMailer().delivers).toBe(false);
    expect(createMailer("outbox", new MemoryDatabase()).delivers).toBe(false);
    expect(createMailer("memory", new MemoryDatabase()).delivers).toBe(false);
  });

  it("uses the real clock when it is not given one", async () => {
    const db = new MemoryDatabase();
    const before = Date.now();
    await new OutboxMailer(db).send(mail(1));
    const [saved] = await db.find("outbox");
    expect(new Date(saved.at).getTime()).toBeGreaterThanOrEqual(before);
    expect(new Date(saved.at).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("keeps the newest 300 messages and drops the oldest, one at a time at the limit", async () => {
    const db = new MemoryDatabase();
    const mailer = new OutboxMailer(db, secondsFrom("2026-01-01T00:00:00Z"));
    for (let i = 0; i < 300; i++) await mailer.send(mail(i));
    expect(await db.count("outbox")).toBe(300);
    expect(await db.findOne("outbox", { subject: "Mail 0" })).not.toBeNull();

    await mailer.send(mail(300));
    expect(await db.count("outbox")).toBe(300);
    expect(await db.findOne("outbox", { subject: "Mail 0" })).toBeNull();
    expect(await db.findOne("outbox", { subject: "Mail 1" })).not.toBeNull();
    expect(await db.findOne("outbox", { subject: "Mail 300" })).not.toBeNull();
  });

  it("trims a backlog that is already over the limit in one go", async () => {
    const db = new MemoryDatabase();
    const clock = secondsFrom("2026-01-01T00:00:00Z");
    for (let i = 0; i < 310; i++) await db.insert("outbox", { id: `old_${i}`, at: clock().toISOString(), ...mail(i) });
    await new OutboxMailer(db, clock).send(mail("new"));
    expect(await db.count("outbox")).toBe(300);
    const kept = new Set((await db.find("outbox")).map((m) => m.subject));
    // 311 messages with room for 300: the 11 oldest (Mail 0 to Mail 10) go, Mail 11 stays
    expect(kept.has("Mail 10")).toBe(false);
    expect(kept.has("Mail 11")).toBe(true);
    expect(kept.has("Mail new")).toBe(true);
  });
});

describe("choosing a mailer", () => {
  it("gives the outbox mailer the clock it was passed", async () => {
    const db = new MemoryDatabase();
    const mailer = createMailer("outbox", db, () => new Date("2027-02-03T04:05:06.000Z"));
    expect(mailer).toBeInstanceOf(OutboxMailer);
    expect(mailer.driver).toBe("outbox");
    await mailer.send(mail(1));
    expect((await db.find("outbox"))[0].at).toBe("2027-02-03T04:05:06.000Z");
  });

  it("collects messages in memory for the tests, in the order they were sent", async () => {
    const mailer = createMailer("memory", new MemoryDatabase());
    expect(mailer).toBeInstanceOf(MemoryMailer);
    expect(mailer.driver).toBe("memory");
    await mailer.send(mail(1));
    await mailer.send(mail(2));
    expect((mailer as MemoryMailer).sent.map((m) => m.subject)).toEqual(["Mail 1", "Mail 2"]);
  });

  it("refuses a mail driver it does not know and says how to add one", () => {
    for (const driver of ["sendgrid", "", "Outbox"]) {
      expect(() => createMailer(driver, new MemoryDatabase()), driver).toThrow(/Unknown MAIL_DRIVER/);
    }
    expect(() => createMailer("sendgrid", new MemoryDatabase())).toThrow(/"sendgrid".*Available: outbox, memory/);
  });
});

describe("server configuration", () => {
  afterEach(() => vi.unstubAllEnvs());
  const clear = (...names: string[]) => names.forEach((n) => vi.stubEnv(n, undefined));
  const unset = () => clear("BADDIE_DATA_DIR", "DB_DRIVER", "STORAGE_DRIVER", "MAIL_DRIVER", "COOKIE_SECURE", "TRUST_PROXY", "VERCEL");

  it("starts a development machine with the file database, local uploads and the outbox", () => {
    unset();
    const cfg = getConfig();
    expect(cfg).toMatchObject({ isProd: false, dbDriver: "file", storageDriver: "local", mailDriver: "outbox", cookieSecure: false, proxyHops: 0 });
    expect(cfg.dataDir).toBe(path.join(process.cwd(), ".data"));
  });

  it("takes the drivers from the environment, and treats an empty value as unset", () => {
    unset();
    vi.stubEnv("DB_DRIVER", "memory");
    vi.stubEnv("STORAGE_DRIVER", "memory");
    vi.stubEnv("MAIL_DRIVER", "memory");
    expect(getConfig()).toMatchObject({ dbDriver: "memory", storageDriver: "memory", mailDriver: "memory" });
    vi.stubEnv("DB_DRIVER", "");
    vi.stubEnv("MAIL_DRIVER", "");
    expect(getConfig()).toMatchObject({ dbDriver: "file", mailDriver: "outbox" });
  });

  it("turns a relative data directory into an absolute one", () => {
    unset();
    vi.stubEnv("BADDIE_DATA_DIR", "somewhere/else");
    expect(getConfig().dataDir).toBe(path.resolve("somewhere/else"));
    vi.stubEnv("BADDIE_DATA_DIR", path.join(tmpdir(), "baddie-abs"));
    expect(getConfig().dataDir).toBe(path.join(tmpdir(), "baddie-abs"));
  });

  it("sends the session cookie over HTTPS only in production, unless told otherwise", () => {
    unset();
    vi.stubEnv("NODE_ENV", "production");
    expect(getConfig()).toMatchObject({ isProd: true, cookieSecure: true });
    for (const off of ["0", "false", "FALSE", "no", "Off"]) {
      vi.stubEnv("COOKIE_SECURE", off);
      expect(getConfig().cookieSecure, off).toBe(false);
    }
    for (const on of ["1", "true", "yes", "anything-else"]) {
      vi.stubEnv("COOKIE_SECURE", on);
      expect(getConfig().cookieSecure, on).toBe(true);
    }
    vi.stubEnv("COOKIE_SECURE", "");
    expect(getConfig().cookieSecure).toBe(true);

    // an empty value means "use the default for this mode", and development defaults to plain cookies
    vi.stubEnv("NODE_ENV", "development");
    expect(getConfig().cookieSecure).toBe(false);
    vi.stubEnv("COOKIE_SECURE", "1");
    expect(getConfig().cookieSecure).toBe(true);
  });

  it("believes no proxy unless one is declared", () => {
    unset();
    expect(getConfig().proxyHops).toBe(0);
    vi.stubEnv("TRUST_PROXY", "");
    expect(getConfig().proxyHops).toBe(0);
  });

  it("counts proxies, never more than five", () => {
    unset();
    const hops = (v: string) => {
      vi.stubEnv("TRUST_PROXY", v);
      return getConfig().proxyHops;
    };
    expect([hops("0"), hops("1"), hops("2"), hops("5"), hops("6"), hops("99"), hops(" 2 ")]).toEqual([0, 1, 2, 5, 5, 5, 2]);
  });

  it("reads yes and no words, and trusts nothing it cannot read", () => {
    unset();
    const hops = (v: string) => {
      vi.stubEnv("TRUST_PROXY", v);
      return getConfig().proxyHops;
    };
    expect([hops("true"), hops("TRUE"), hops("yes"), hops("on")]).toEqual([1, 1, 1, 1]);
    expect([hops("false"), hops("no"), hops("off"), hops("ture"), hops("banana"), hops("-1"), hops("1.5"), hops("1,2")]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("recognises Vercel as one proxy, which an explicit setting overrides", () => {
    unset();
    vi.stubEnv("VERCEL", "1");
    expect(getConfig().proxyHops).toBe(1);
    vi.stubEnv("TRUST_PROXY", "0");
    expect(getConfig().proxyHops).toBe(0);
    vi.stubEnv("TRUST_PROXY", "false");
    expect(getConfig().proxyHops).toBe(0);
    vi.stubEnv("TRUST_PROXY", "2");
    expect(getConfig().proxyHops).toBe(2);
  });
});

describe("the key that signs order links", () => {
  let dir: string;
  const forget = () => {
    delete (globalThis as { __baddieSecret?: unknown }).__baddieSecret;
  };
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "baddie-secret-"));
    forget();
    vi.stubEnv("BADDIE_DATA_DIR", dir);
    vi.stubEnv("NODE_ENV", "test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    forget();
    rmSync(dir, { recursive: true, force: true });
  });

  const LONG = "k".repeat(32);

  it("uses AUTH_SECRET when it is long enough, and writes nothing to disk", () => {
    vi.stubEnv("AUTH_SECRET", LONG);
    expect(getAuthSecret().toString("utf8")).toBe(LONG);
    expect(existsSync(path.join(dir, ".auth-secret"))).toBe(false);
  });

  it("refuses an AUTH_SECRET shorter than 32 characters, even while developing", () => {
    vi.stubEnv("AUTH_SECRET", "k".repeat(31));
    expect(() => getAuthSecret()).toThrow(/shorter than 32 characters/);
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getAuthSecret()).toThrow(/shorter than 32 characters/);
  });

  it("will not guess a key in production", () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getAuthSecret()).toThrow(/required in production/);
    expect(existsSync(path.join(dir, ".auth-secret"))).toBe(false);
  });

  it("makes one for development, keeps it private, and keeps using the same one", () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    const first = getAuthSecret();
    expect(first.length).toBeGreaterThanOrEqual(32);
    const file = path.join(dir, ".auth-secret");
    expect(readFileSync(file, "utf8").trim()).toBe(first.toString("utf8"));
    if (process.platform !== "win32") expect(statSync(file).mode & 0o777).toBe(0o600);

    expect(getAuthSecret()).toBe(first); // remembered in memory
    forget();
    expect(getAuthSecret().equals(first)).toBe(true); // and found again on disk after a restart
  });

  it("creates the data directory when it does not exist yet", () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    vi.stubEnv("BADDIE_DATA_DIR", path.join(dir, "deep", "er"));
    getAuthSecret();
    expect(existsSync(path.join(dir, "deep", "er", ".auth-secret"))).toBe(true);
  });

  it("keeps a secret someone placed there, whitespace around it ignored", () => {
    vi.stubEnv("AUTH_SECRET", undefined);
    const file = path.join(dir, ".auth-secret");
    writeFileSync(file, `  ${LONG}\n`);
    chmodSync(file, 0o600);
    expect(getAuthSecret().toString("utf8")).toBe(LONG);
  });

  it("follows a change of settings instead of serving an old key", () => {
    vi.stubEnv("AUTH_SECRET", "a".repeat(40));
    const a = getAuthSecret();
    vi.stubEnv("AUTH_SECRET", "b".repeat(40));
    const b = getAuthSecret();
    expect(a.equals(b)).toBe(false);
    vi.stubEnv("AUTH_SECRET", "a".repeat(40));
    expect(getAuthSecret().equals(a)).toBe(true);
  });
});
