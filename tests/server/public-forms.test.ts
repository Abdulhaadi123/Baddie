import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_TOPICS } from "@/lib/contact";
import { LIMITS } from "@/server/auth/rate-limit";
import { submitContact, subscribeToNewsletter } from "@/server/services/engagement";
import { HOUR, MINUTE, createTestContext, type TestContext } from "../helpers";

let t: TestContext;
beforeEach(async () => {
  t = await createTestContext({ seed: true });
});
afterEach(() => vi.restoreAllMocks());

const message = (over: Record<string, unknown> = {}) => ({
  name: "Sara Khan",
  email: "sara@example.com",
  phone: "",
  topic: "order",
  order: "",
  message: "Where is my parcel? I ordered it a week ago.",
  ...over,
});
const stored = () => t.ctx.db.find("messages");

describe("the contact form", () => {
  it("keeps the message, tidied, and tells the visitor it worked", async () => {
    const result = await submitContact(t.ctx, message({ name: "  Sara Khan ", email: "  Sara@Example.COM ", phone: "+92 300 1234567", order: "bd-10241" }), "203.0.113.5");
    expect(result).toEqual({ ok: true });
    const [saved] = await stored();
    expect(saved).toMatchObject({
      name: "Sara Khan",
      email: "sara@example.com",
      phone: "03001234567",
      topic: "order",
      orderRef: "BD-10241",
      message: "Where is my parcel? I ordered it a week ago.",
      status: "new",
      note: "",
      ip: "203.0.113.5",
      at: "2026-12-08T10:00:00.000Z",
    });
    expect(saved.id).toMatch(/^msg_/);
  });

  it("emails the shop with everything it needs and a link to the message", async () => {
    await t.ctx.db.update("settings", "store", { email: "owner@baddie.test" });
    await submitContact(t.ctx, message({ phone: "0300 1234567", order: "BD-10241", topic: "returns" }), "203.0.113.5");
    expect(t.mailer.sent).toHaveLength(1);
    const mail = t.mailer.sent[0];
    expect(mail.to).toBe("owner@baddie.test");
    expect(mail.kind).toBe("contact-message");
    expect(mail.subject).toBe("New message from Sara Khan: A return or refund");
    for (const line of ["From: Sara Khan <sara@example.com>", "Phone: 0300 1234567", "Order: BD-10241", "About: A return or refund", "Where is my parcel?", "http://shop.test/admin/messages"]) {
      expect(mail.text, line).toContain(line);
    }
  });

  it("leaves out the phone and order lines when the visitor gave none", async () => {
    await submitContact(t.ctx, message(), "203.0.113.5");
    expect(t.mailer.sent[0].text).not.toContain("Phone:");
    expect(t.mailer.sent[0].text).not.toContain("Order:");
  });

  it("accepts every topic on the form, and nothing else", async () => {
    for (const [i, topic] of CONTACT_TOPICS.entries()) expect(await submitContact(t.ctx, message({ topic: topic.id, email: `t${i}@example.com` }), null), topic.id).toEqual({ ok: true });
    expect(await stored()).toHaveLength(CONTACT_TOPICS.length);
    for (const topic of ["spam", "", "ORDER", " order "]) {
      const refused = await submitContact(t.ctx, message({ topic, email: "other@example.com" }), null);
      // a stray space is tidied away, anything else is not one of the choices
      if (topic === " order ") expect(refused).toEqual({ ok: true });
      else expect(refused, topic).toMatchObject({ ok: false, errors: { topic: expect.any(String) } });
    }
  });

  it("cuts over-long text down instead of storing it, and unifies line endings", async () => {
    await submitContact(t.ctx, message({ name: "N".repeat(300), message: `${"a".repeat(1990)}\r\n${"b".repeat(100)}` }), null);
    const [saved] = await stored();
    expect(saved.name).toHaveLength(120);
    expect(saved.message).toHaveLength(2000);
    expect(saved.message).not.toContain("\r");
    expect(saved.message.charAt(1990)).toBe("\n");
  });

  it("explains what to fix, field by field, and keeps nothing", async () => {
    const empty = await submitContact(t.ctx, { name: "", email: "", phone: "", topic: "", order: "", message: "" }, null);
    expect(empty).toMatchObject({ ok: false });
    expect(Object.keys((empty as { errors: Record<string, string> }).errors).sort()).toEqual(["email", "message", "name", "topic"]);

    const cases: [Record<string, unknown>, string][] = [
      [{ name: "S" }, "name"],
      [{ email: "not-an-email" }, "email"],
      [{ phone: "12" }, "phone"],
      [{ phone: "call me maybe" }, "phone"],
      [{ order: "hello" }, "order"],
      [{ message: "too short" }, "message"],
      [{ message: "          " }, "message"],
    ];
    for (const [over, field] of cases) {
      const result = await submitContact(t.ctx, message(over), null);
      expect(result, field).toMatchObject({ ok: false, errors: { [field]: expect.any(String) } });
      expect(Object.keys((result as { errors: object }).errors), field).toEqual([field]);
    }
    expect(await stored()).toHaveLength(0);
    expect(t.mailer.sent).toHaveLength(0);
  });

  it("treats phone and order number as optional, and accepts the usual ways of writing them", async () => {
    for (const [i, over] of [{ phone: "" }, { phone: "0300-1234567" }, { phone: "+92 300 1234567" }, { phone: "042 1234567" }, { order: "BD-10241" }, { order: "#10241" }, { order: "10241" }, { order: "bd 10241" }].entries()) {
      expect(await submitContact(t.ctx, message({ ...over, email: `x${i}@example.com` }), null), JSON.stringify(over)).toEqual({ ok: true });
    }
  });

  it("quietly drops what a robot sends, and does not count it against anyone", async () => {
    expect(await submitContact(t.ctx, { ...message(), website: "http://buy-pills.example" }, "203.0.113.5")).toEqual({ ok: true });
    expect(await stored()).toHaveLength(0);
    expect(t.mailer.sent).toHaveLength(0);
    expect(await t.ctx.db.count("rateLimits")).toBe(0);
    // an empty or blank hidden field is what a real browser sends
    expect(await submitContact(t.ctx, { ...message(), website: "   " }, "203.0.113.5")).toEqual({ ok: true });
    expect(await stored()).toHaveLength(1);
  });

  it("does not count a form with mistakes against the visitor's limit", async () => {
    for (let i = 0; i < 10; i++) expect((await submitContact(t.ctx, message({ message: "short" }), "203.0.113.5")).ok).toBe(false);
    expect(await t.ctx.db.count("rateLimits")).toBe(0);
    expect(await submitContact(t.ctx, message(), "203.0.113.5")).toEqual({ ok: true });
  });

  it("allows five messages an hour from one connection, then says when to try again", async () => {
    expect(LIMITS.contactByIp.limit).toBe(5);
    for (let i = 0; i < 5; i++) expect(await submitContact(t.ctx, message({ email: `p${i}@example.com` }), "203.0.113.5"), `message ${i + 1}`).toEqual({ ok: true });
    const sixth = await submitContact(t.ctx, message({ email: "p5@example.com" }), "203.0.113.5");
    expect(sixth).toMatchObject({ ok: false, retryAfterSec: 3600 });
    expect((sixth as { error: string }).error).toMatch(/too many messages/i);
    expect(await stored()).toHaveLength(5);
    expect(t.mailer.sent).toHaveLength(5);

    t.clock.advance(10 * MINUTE);
    expect(await submitContact(t.ctx, message({ email: "p5@example.com" }), "203.0.113.5")).toMatchObject({ ok: false, retryAfterSec: 3000 });
    // somebody else is unaffected
    expect(await submitContact(t.ctx, message({ email: "q@example.com" }), "198.51.100.9")).toEqual({ ok: true });
    t.clock.advance(50 * MINUTE + 1000);
    expect(await submitContact(t.ctx, message({ email: "p5@example.com" }), "203.0.113.5")).toEqual({ ok: true });
  });

  it("allows five messages an hour from one email address, however the address is written", async () => {
    const spellings = ["sara@example.com", "SARA@example.com", " Sara@Example.com", "sara@EXAMPLE.com", "sArA@example.com"];
    for (const [i, email] of spellings.entries()) expect(await submitContact(t.ctx, message({ email }), `203.0.113.${i + 10}`), email).toEqual({ ok: true });
    const sixth = await submitContact(t.ctx, message({ email: "SARA@EXAMPLE.COM" }), "203.0.113.99");
    expect(sixth).toMatchObject({ ok: false });
    expect((sixth as { retryAfterSec: number }).retryAfterSec).toBeGreaterThan(0);
    expect((sixth as { retryAfterSec: number }).retryAfterSec).toBeLessThanOrEqual(HOUR / 1000);
  });

  it("skips the per-connection limit when the connection is unknown, but still limits each email", async () => {
    for (let i = 0; i < 8; i++) expect((await submitContact(t.ctx, message({ email: `u${i}@example.com` }), null)).ok, `visitor ${i}`).toBe(true);
    expect(await t.ctx.db.count("rateLimits", {})).toBe(8); // one per email, none per address
    for (let i = 0; i < 4; i++) await submitContact(t.ctx, message({ email: "same@example.com" }), null);
    expect((await submitContact(t.ctx, message({ email: "same@example.com" }), null)).ok).toBe(true); // the fifth
    expect((await submitContact(t.ctx, message({ email: "same@example.com" }), null)).ok).toBe(false); // the sixth
    expect((await stored()).every((m) => m.ip === null)).toBe(true);
  });

  it("stores a message even when the notification email cannot be queued", async () => {
    const problem = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(t.mailer, "send").mockRejectedValue(new Error("mail server down"));
    expect(await submitContact(t.ctx, message(), "203.0.113.5")).toEqual({ ok: true });
    expect(await stored()).toHaveLength(1);
    expect(problem).toHaveBeenCalledOnce();
  });
});

describe("the newsletter sign-up", () => {
  const subscribers = () => t.ctx.db.find("subscribers");

  it("adds a new subscriber, with the address in lower case and where they signed up", async () => {
    expect(await subscribeToNewsletter(t.ctx, { email: "  Sara@Example.COM ", source: "footer" }, "203.0.113.5")).toEqual({ ok: true });
    const [sub] = await subscribers();
    expect(sub).toMatchObject({ email: "sara@example.com", source: "footer", subscribedAt: "2026-12-08T10:00:00.000Z", unsubscribedAt: null });
    expect(sub.id).toMatch(/^sub_/);
  });

  it("says the sign-up came from the site when nothing else is said, and cuts a long source short", async () => {
    for (const [i, source] of [undefined, null, "", "   "].entries()) await subscribeToNewsletter(t.ctx, { email: `a${i}@example.com`, source }, null);
    expect((await subscribers()).every((s) => s.source === "site")).toBe(true);
    await subscribeToNewsletter(t.ctx, { email: "long@example.com", source: "x".repeat(100) }, null);
    expect((await t.ctx.db.findOne("subscribers", { email: "long@example.com" }))!.source).toHaveLength(40);
  });

  it("treats signing up twice as success, without making a second entry or revealing anything", async () => {
    const first = await subscribeToNewsletter(t.ctx, { email: "sara@example.com" }, null);
    t.clock.advance(HOUR);
    const again = await subscribeToNewsletter(t.ctx, { email: "SARA@example.com" }, null);
    expect(again).toEqual(first);
    const all = await subscribers();
    expect(all).toHaveLength(1);
    expect(all[0].subscribedAt).toBe("2026-12-08T10:00:00.000Z");
  });

  it("welcomes someone back who had unsubscribed, keeping their entry", async () => {
    await subscribeToNewsletter(t.ctx, { email: "sara@example.com", source: "footer" }, null);
    const [before] = await subscribers();
    await t.ctx.db.update("subscribers", before.id, { unsubscribedAt: "2026-12-08T10:30:00.000Z" });
    t.clock.advance(2 * HOUR);
    expect(await subscribeToNewsletter(t.ctx, { email: "sara@example.com" }, null)).toEqual({ ok: true });
    const all = await subscribers();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: before.id, unsubscribedAt: null, subscribedAt: "2026-12-08T12:00:00.000Z", source: "footer" });
  });

  it("refuses what is not an email address, and keeps nothing", async () => {
    for (const email of ["nope", "", "a b@example.com", undefined, null, 42]) {
      expect(await subscribeToNewsletter(t.ctx, { email }, null), String(email)).toEqual({ ok: false, errors: { email: expect.stringContaining("valid email") } });
    }
    expect(await subscribers()).toHaveLength(0);
    // and those mistakes do not use up the visitor's limit
    expect(await t.ctx.db.count("rateLimits")).toBe(0);
  });

  it("quietly drops what a robot sends", async () => {
    expect(await subscribeToNewsletter(t.ctx, { email: "bot@example.com", website: "http://spam.example" }, "203.0.113.5")).toEqual({ ok: true });
    expect(await subscribers()).toHaveLength(0);
    expect(await t.ctx.db.count("rateLimits")).toBe(0);
  });

  it("allows ten sign-ups an hour from one connection", async () => {
    expect(LIMITS.newsletterByIp.limit).toBe(10);
    for (let i = 0; i < 10; i++) expect(await subscribeToNewsletter(t.ctx, { email: `n${i}@example.com` }, "203.0.113.5"), `sign-up ${i + 1}`).toEqual({ ok: true });
    const eleventh = await subscribeToNewsletter(t.ctx, { email: "n10@example.com" }, "203.0.113.5");
    expect(eleventh).toMatchObject({ ok: false, error: "Too many attempts. Please try again later.", retryAfterSec: 3600 });
    expect(await subscribers()).toHaveLength(10);
    expect(await subscribeToNewsletter(t.ctx, { email: "n10@example.com" }, "198.51.100.9")).toEqual({ ok: true });
    t.clock.advance(HOUR + 1000);
    expect(await subscribeToNewsletter(t.ctx, { email: "n11@example.com" }, "203.0.113.5")).toEqual({ ok: true });
  });

  it("allows five attempts an hour for one email address, wherever they come from", async () => {
    expect(LIMITS.newsletterByEmail.limit).toBe(5);
    for (let i = 0; i < 5; i++) expect((await subscribeToNewsletter(t.ctx, { email: "same@example.com" }, `203.0.113.${i + 1}`)).ok, `attempt ${i + 1}`).toBe(true);
    expect(await subscribeToNewsletter(t.ctx, { email: "SAME@example.com" }, "203.0.113.77")).toMatchObject({ ok: false, retryAfterSec: expect.any(Number) });
    expect(await subscribers()).toHaveLength(1);
  });

  it("skips the per-connection limit when the connection is unknown", async () => {
    for (let i = 0; i < 12; i++) expect((await subscribeToNewsletter(t.ctx, { email: `m${i}@example.com` }, null)).ok, `sign-up ${i + 1}`).toBe(true);
    expect(await subscribers()).toHaveLength(12);
  });
});
