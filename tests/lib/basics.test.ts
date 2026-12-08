import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTACT_TOPICS, validateContact, type ContactInput } from "@/lib/contact";
import { formatDate, formatDateTime, formatDateTimeLong, formatPKR, plural, storeDay } from "@/lib/format";
import { absoluteUrl, getSiteUrl } from "@/lib/site";
import { isEmail, isPhone, normalizePhone, safeNext } from "@/lib/validation";

describe("money and dates", () => {
  it("writes rupees with thousands separators, rounded", () => {
    expect(formatPKR(0)).toBe("Rs 0");
    expect(formatPKR(999)).toBe("Rs 999");
    expect(formatPKR(15000)).toBe("Rs 15,000");
    expect(formatPKR(1234567)).toBe("Rs 1,234,567");
    expect(formatPKR(1234.5)).toBe("Rs 1,235");
    expect(formatPKR(0.4)).toBe("Rs 0");
  });

  it("shows dates in the shop's own time zone (Pakistan, UTC+5), the same for everyone", () => {
    const moment = "2026-12-08T10:00:00.000Z"; // 15:00 in Pakistan
    expect(formatDate(moment)).toBe("8 Dec 2026");
    expect(formatDateTime(moment)).toMatch(/^8 Dec,? 15:00$/);
    expect(formatDateTimeLong(moment)).toMatch(/^8 Dec 2026,? 15:00$/);
    expect(formatDate("2026-12-08T20:30:00.000Z")).toBe("9 Dec 2026"); // already tomorrow there
  });

  it("names the calendar day of a sale by Pakistan's clock, to the millisecond, all year", () => {
    expect(storeDay("2026-12-08T18:59:59.999Z")).toBe("2026-12-08"); // 23:59:59.999
    expect(storeDay("2026-12-08T19:00:00.000Z")).toBe("2026-12-09"); // midnight
    expect(storeDay("2026-12-31T19:00:00.000Z")).toBe("2027-01-01");
    expect(storeDay("2026-06-30T19:00:00.000Z")).toBe("2026-07-01"); // no daylight saving
    expect(storeDay(new Date("2026-12-08T20:30:00.000Z"))).toBe("2026-12-09");
  });

  it("counts things with the right word", () => {
    expect(plural(1, "item")).toBe("1 item");
    expect(plural(0, "item")).toBe("0 items");
    expect(plural(2, "item")).toBe("2 items");
    expect(plural(2, "box", "boxes")).toBe("2 boxes");
    expect(plural(1, "box", "boxes")).toBe("1 box");
  });
});

describe("safeNext: where to go after a customer signs in", () => {
  it("keeps paths on this site, with their query and fragment", () => {
    for (const p of ["/account", "/account/orders", "/checkout?step=2", "/product/red-flag#reviews", "/"]) expect(safeNext(p), p).toBe(p);
  });

  it("falls back for anything empty or missing", () => {
    expect(safeNext(null)).toBe("/account");
    expect(safeNext(undefined)).toBe("/account");
    expect(safeNext("")).toBe("/account");
    expect(safeNext("", "/shop")).toBe("/shop");
  });

  it("will not send anyone to another site", () => {
    const hostile = ["https://evil.test", "http://evil.test/account", "//evil.test", "///evil.test", "/\\evil.test", "\\\\evil.test", "javascript:alert(1)", "data:text/html,hi", "evil.test", "account", "@evil.test"];
    for (const p of hostile) expect(safeNext(p), p).toBe("/account");
  });

  it("refuses the tricks browsers undo: a tab, a line break or a backslash turns '/' + '/evil.test' into another site", () => {
    // browsers remove tabs and line breaks from addresses, and read a backslash as a slash
    for (const p of ["/\t/evil.test", "/\n/evil.test", "/\r/evil.test", "/\r\n/evil.test", "/a\\..\\evil.test", "/account\u0000", "/account\u007f", "/account\r\nLocation: https://evil.test"]) {
      expect(safeNext(p), JSON.stringify(p)).toBe("/account");
      expect(new URL(safeNext(p), "https://shop.test").origin).toBe("https://shop.test");
    }
  });

  it("refuses very long values", () => {
    expect(safeNext(`/${"a".repeat(499)}`)).toBe(`/${"a".repeat(499)}`); // 500 characters
    expect(safeNext(`/${"a".repeat(500)}`)).toBe("/account");
  });

  it("never lets any of a thousand hostile-looking strings leave the site", () => {
    const parts = ["/", "//", "\\", "\t", "\n", "\r", " ", "%09", "%2F", "%5C", ".", "..", "evil.test", "https:", "javascript:", "account", "?", "#", "@", ":", "​"];
    let seed = 8122026;
    const next = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 1000; i++) {
      const value = Array.from({ length: 1 + Math.floor(next() * 7) }, () => parts[Math.floor(next() * parts.length)]).join("");
      const where = safeNext(value);
      expect(new URL(where, "https://shop.test").origin, JSON.stringify(value)).toBe("https://shop.test");
    }
  });
});

describe("email and phone checks", () => {
  it("accepts ordinary addresses, trimmed", () => {
    for (const e of ["a@b.co", " a@b.co ", "first.last+tag@sub.example.com", "x_y@example.pk"]) expect(isEmail(e), e).toBe(true);
  });

  // the check is deliberately loose: it catches typos, and the verification email is the real test of an address
  it("refuses what is plainly not an address", () => {
    for (const e of ["", "a@b", "a@b.c", "a b@c.com", "@b.com", "a@@b.com", "a@b..", "a@b.c o", "plain", "a@"]) expect(isEmail(e), e).toBe(false);
  });

  it("writes Pakistani numbers one way, however they were typed", () => {
    for (const typed of ["0300 1234567", "+92 300 1234567", "0092 300 1234567", "92 300 1234567", "923001234567", "(0300) 123-4567", "0300-1234567"]) {
      expect(normalizePhone(typed), typed).toBe("03001234567");
    }
    expect(normalizePhone("(021) 3456-7890")).toBe("02134567890");
    expect(normalizePhone("+1 415 555 2671")).toBe("+14155552671");
    expect(normalizePhone("")).toBe("");
  });

  it("accepts a mobile or a landline with its area code, and nothing else", () => {
    for (const p of ["0300 1234567", "+92 300 1234567", "021 34567890", "042-35761234", "03001234567"]) expect(isPhone(p), p).toBe(true);
    for (const p of ["", "123", "0300 12345", "+1 415 555 2671", "0300-ABC-4567", "300 1234567", "0300 12345678901"]) expect(isPhone(p), p).toBe(false);
  });
});

describe("the contact form check", () => {
  const good: ContactInput = { name: "Sara Ali", email: "sara@example.com", phone: "0300 1234567", topic: "order", order: "BD-10241", message: "Where is my parcel? It was due on Monday." };
  const check = (change: Partial<ContactInput>) => validateContact({ ...good, ...change });

  it("passes a complete message, with or without the optional parts", () => {
    expect(validateContact(good)).toEqual({});
    expect(check({ phone: "", order: "" })).toEqual({});
    expect(check({ phone: "   ", order: "   " })).toEqual({});
  });

  it("offers the topics the admin panel's inbox knows", () => {
    expect(CONTACT_TOPICS.map((t) => t.id)).toEqual(["order", "returns", "product", "business", "other"]);
  });

  it("asks for a name of at least two letters", () => {
    expect(check({ name: "" })).toEqual({ name: "Enter your name." });
    expect(check({ name: " A " })).toHaveProperty("name");
    expect(check({ name: "Al" })).toEqual({});
  });

  it("asks for a real email, and a phone number only when one is given", () => {
    expect(check({ email: "sara@" })).toHaveProperty("email");
    expect(check({ email: "" })).toHaveProperty("email");
    expect(check({ phone: "12345" })).toHaveProperty("phone");
    expect(check({ phone: "+92 300 1234567" })).toEqual({});
  });

  it("accepts the ways people write an order number, and refuses the rest", () => {
    for (const o of ["BD-10241", "bd 10241", "bd10241", "#10241", "10241", "BD - 1024"]) expect(check({ order: o }), o).toEqual({});
    for (const o of ["BD", "123", "ABC-123456", "BD-10241-X", "order 10241"]) expect(check({ order: o }), o).toHaveProperty("order");
  });

  it("wants a message of a sentence or more, and not an essay", () => {
    expect(check({ message: "" })).toHaveProperty("message");
    expect(check({ message: "   short   " })).toHaveProperty("message");
    expect(check({ message: "Hello there!" })).toEqual({});
    expect(check({ message: "x".repeat(2000) })).toEqual({});
    expect(check({ message: "x".repeat(2001) })).toEqual({ message: "Please keep it under 2,000 characters." });
  });

  it("reports every problem at once", () => {
    expect(Object.keys(validateContact({ name: "", email: "no", phone: "1", topic: "", order: "x", message: "" })).sort()).toEqual(["email", "message", "name", "order", "phone"]);
  });
});

describe("the site's own address", () => {
  const env = (vars: Record<string, string>) => {
    for (const name of ["NEXT_PUBLIC_SITE_URL", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_ENV", "PORT"]) vi.stubEnv(name, vars[name] ?? "");
  };
  afterEach(() => vi.unstubAllEnvs());

  it("uses the address set for the site, with a scheme, without trailing slashes", () => {
    env({ NEXT_PUBLIC_SITE_URL: "https://baddie.pk/" });
    expect(getSiteUrl()).toBe("https://baddie.pk");
    env({ NEXT_PUBLIC_SITE_URL: "baddie.pk" });
    expect(getSiteUrl()).toBe("https://baddie.pk");
    env({ NEXT_PUBLIC_SITE_URL: "  http://localhost:3100//  " });
    expect(getSiteUrl()).toBe("http://localhost:3100");
  });

  it("falls back to the hosting provider's addresses, then to this computer", () => {
    env({ VERCEL_ENV: "preview", VERCEL_URL: "baddie-git-feature.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "baddie.vercel.app" });
    expect(getSiteUrl()).toBe("https://baddie-git-feature.vercel.app");
    env({ VERCEL_ENV: "production", VERCEL_URL: "baddie-abc.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "baddie.vercel.app" });
    expect(getSiteUrl()).toBe("https://baddie.vercel.app");
    env({ VERCEL_URL: "baddie-abc.vercel.app" });
    expect(getSiteUrl()).toBe("https://baddie-abc.vercel.app");
    env({ NEXT_PUBLIC_SITE_URL: "   " });
    expect(getSiteUrl()).toBe("http://localhost:3000");
    env({ PORT: "4000" });
    expect(getSiteUrl()).toBe("http://localhost:4000");
  });

  it("makes picture addresses absolute, and leaves full addresses alone", () => {
    expect(absoluteUrl("https://baddie.pk", "/media/2026/12/a.png")).toBe("https://baddie.pk/media/2026/12/a.png");
    expect(absoluteUrl("https://baddie.pk", "media/a.png")).toBe("https://baddie.pk/media/a.png");
    expect(absoluteUrl("https://baddie.pk", "https://cdn.example/a.png")).toBe("https://cdn.example/a.png");
    expect(absoluteUrl("https://baddie.pk", "HTTP://CDN.EXAMPLE/a.png")).toBe("HTTP://CDN.EXAMPLE/a.png");
  });
});
