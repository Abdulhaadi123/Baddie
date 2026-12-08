import { beforeEach, describe, expect, it } from "vitest";
import { resolveSession } from "@/server/auth/session";
import {
  changeCustomerPassword,
  clearWishlist,
  deleteCustomerAccount,
  setWishlisted,
  isCustomerResetTokenValid,
  loginCustomer,
  makeDefaultAddress,
  mergeWishlist,
  registerCustomer,
  removeAddress,
  requestCustomerPasswordReset,
  resendVerification,
  resetCustomerPasswordWithToken,
  saveAddress,
  toggleWishlist,
  updateProfile,
  verifyCustomerEmail,
} from "@/server/services/customers";
import { createTestContext, DAY, HOUR, MINUTE, STRONG, type TestContext } from "../helpers";

const SANA = { name: "Sana Malik", email: "sana@example.com", phone: "0300 1234567", password: STRONG };
const tokenFrom = (mail: { text: string }) => /token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];
const lastMail = (t: TestContext, kind: string) => [...t.mailer.sent].reverse().find((m) => m.kind === kind)!;

async function setup() {
  const t = await createTestContext({ seed: true });
  const r = await registerCustomer(t.ctx, { ...SANA, ip: "1.1.1.1" });
  if (!r.ok) throw new Error(r.error);
  return { ...t, customer: r.customer, token: r.token, expiresAt: r.expiresAt };
}
type Setup = Awaited<ReturnType<typeof setup>>;

describe("registering", () => {
  it("creates the account, signs the shopper in and asks them to confirm the email", async () => {
    const t = await setup();
    expect(t.customer).toMatchObject({ email: "sana@example.com", name: "Sana Malik", phone: "03001234567", emailVerified: false, addresses: [], wishlist: [] });
    expect(JSON.stringify(t.customer)).not.toMatch(/passwordHash|scrypt/);
    expect((await resolveSession(t.ctx, "customer", t.token))?.subjectId).toBe(t.customer.id);
    expect(t.expiresAt).toBe(new Date(t.clock.now.getTime() + 90 * DAY).toISOString());
    const mail = lastMail(t, "email-verify");
    expect(mail.to).toBe("sana@example.com");
    expect(mail.text).toContain("http://shop.test/verify-email?token=");
    const stored = await t.ctx.db.get("customers", t.customer.id);
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(stored?.passwordHash).not.toContain(STRONG);
  });

  it("normalises the email and refuses a second account for it", async () => {
    const t = await setup();
    const again = await registerCustomer(t.ctx, { ...SANA, email: "  SANA@Example.com ", ip: "1.1.1.2" });
    expect(again).toMatchObject({ ok: false, field: "email" });
    expect(await t.ctx.db.count("customers")).toBe(1);
  });

  it("checks the details and the password policy", async () => {
    const t = await createTestContext({ seed: true });
    expect(await registerCustomer(t.ctx, { ...SANA, email: "nope" })).toMatchObject({ ok: false });
    expect(await registerCustomer(t.ctx, { ...SANA, name: "S" })).toMatchObject({ ok: false, field: "name" });
    expect(await registerCustomer(t.ctx, { ...SANA, phone: "12" })).toMatchObject({ ok: false, field: "phone" });
    expect(await registerCustomer(t.ctx, { ...SANA, password: "short" })).toMatchObject({ ok: false, field: "password" });
    expect(await registerCustomer(t.ctx, { ...SANA, password: "password123" })).toMatchObject({ ok: false, field: "password" });
    expect(await registerCustomer(t.ctx, { ...SANA, password: "sana@example.com" })).toMatchObject({ ok: false, field: "password" });
    expect(await t.ctx.db.count("customers")).toBe(0);
  });

  it("limits sign-ups per address", async () => {
    const t = await createTestContext({ seed: true });
    for (let i = 0; i < 10; i++) expect((await registerCustomer(t.ctx, { ...SANA, email: `user${i}@example.com`, ip: "3.3.3.3" })).ok).toBe(true);
    const r = await registerCustomer(t.ctx, { ...SANA, email: "one-more@example.com", ip: "3.3.3.3" });
    expect(r.ok === false && r.error).toMatch(/Too many/);
  });

  it("subscribes to the newsletter only when asked", async () => {
    const t = await createTestContext({ seed: true });
    await registerCustomer(t.ctx, { ...SANA, newsletter: false });
    expect(await t.ctx.db.count("subscribers")).toBe(0);
    await registerCustomer(t.ctx, { ...SANA, email: "b@example.com", newsletter: true });
    expect(await t.ctx.db.findOne("subscribers", { email: "b@example.com" })).toMatchObject({ source: "account" });
  });
});

describe("signing in", () => {
  let t: Setup;
  beforeEach(async () => (t = await setup()));

  it("signs in with the right password, in any case of email", async () => {
    const r = await loginCustomer(t.ctx, { email: "SANA@example.com", password: STRONG, ip: "2.2.2.2", userAgent: "Chrome" });
    expect(r.ok && r.customer.id).toBe(t.customer.id);
  });

  it("gives one answer for a wrong password, an unknown email and a disabled account", async () => {
    await t.ctx.db.update("customers", t.customer.id, { disabled: true });
    const disabled = await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "2.2.2.3" });
    const wrong = await loginCustomer(t.ctx, { email: SANA.email, password: "not-the-password", ip: "2.2.2.4" });
    const unknown = await loginCustomer(t.ctx, { email: "ghost@example.com", password: "whatever-it-is", ip: "2.2.2.5" });
    expect(wrong).toEqual({ ok: false, error: "That email and password do not match." });
    expect(unknown).toEqual(wrong);
    expect(disabled).toEqual(wrong);
  });

  it("locks after repeated failures (unknown emails too), then recovers", async () => {
    for (let i = 0; i < 5; i++) await loginCustomer(t.ctx, { email: SANA.email, password: `wrong-${i}`, ip: `4.4.4.${i}` });
    const locked = await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "4.4.4.99" });
    expect(locked.ok === false && locked.error).toMatch(/Too many/);
    for (let i = 0; i < 5; i++) await loginCustomer(t.ctx, { email: "ghost@example.com", password: "x", ip: `5.5.5.${i}` });
    const ghost = await loginCustomer(t.ctx, { email: "ghost@example.com", password: "x", ip: "5.5.5.99" });
    expect(ghost.ok === false && /Too many/.test(ghost.error)).toBe(true);
    t.clock.advance(16 * MINUTE);
    expect((await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "4.4.4.99" })).ok).toBe(true);
  });

  it("keeps a shopper signed in while they come back, forgets them after a month away", async () => {
    t.clock.advance(20 * DAY);
    expect(await resolveSession(t.ctx, "customer", t.token)).not.toBeNull(); // visit slides the idle window
    t.clock.advance(29 * DAY);
    expect(await resolveSession(t.ctx, "customer", t.token)).not.toBeNull();
    t.clock.advance(31 * DAY); // 31 days without a visit
    expect(await resolveSession(t.ctx, "customer", t.token)).toBeNull();
  });

  it("still ends a session that is used every week once it is 90 days old", async () => {
    for (let week = 1; week <= 12; week++) {
      t.clock.advance(7 * DAY);
      expect(await resolveSession(t.ctx, "customer", t.token)).not.toBeNull(); // day 84 at the last pass
    }
    t.clock.advance(7 * DAY); // day 91
    expect(await resolveSession(t.ctx, "customer", t.token)).toBeNull();
  });

  it("a customer session is never valid as a staff session", async () => {
    expect(await resolveSession(t.ctx, "staff", t.token)).toBeNull();
  });
});

describe("confirming the email", () => {
  let t: Setup;
  beforeEach(async () => (t = await setup()));

  it("confirms once and only once", async () => {
    const token = tokenFrom(lastMail(t, "email-verify"));
    expect(await verifyCustomerEmail(t.ctx, token)).toEqual({ ok: true, email: "sana@example.com" });
    expect((await t.ctx.db.get("customers", t.customer.id))?.emailVerifiedAt).toBe(t.clock.now.toISOString());
    expect((await verifyCustomerEmail(t.ctx, token)).ok).toBe(false);
  });

  it("rejects a forged or expired link", async () => {
    expect((await verifyCustomerEmail(t.ctx, "forged-token")).ok).toBe(false);
    const token = tokenFrom(lastMail(t, "email-verify"));
    t.clock.advance(49 * HOUR);
    expect((await verifyCustomerEmail(t.ctx, token)).ok).toBe(false);
    expect((await t.ctx.db.get("customers", t.customer.id))?.emailVerifiedAt).toBeNull();
  });

  it("a password-reset link is not a verification link", async () => {
    await requestCustomerPasswordReset(t.ctx, { email: SANA.email });
    expect((await verifyCustomerEmail(t.ctx, tokenFrom(lastMail(t, "customer-password-reset")))).ok).toBe(false);
  });

  it("resending is limited", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await resendVerification(t.ctx, t.customer.id));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    await verifyCustomerEmail(t.ctx, tokenFrom(lastMail(t, "email-verify")));
    expect((await resendVerification(t.ctx, t.customer.id)).ok).toBe(true); // already confirmed: nothing to do
  });
});

describe("forgotten passwords", () => {
  let t: Setup;
  beforeEach(async () => (t = await setup()));

  it("emails a one-hour link, and the same request for an unknown email sends nothing and says nothing different", async () => {
    await requestCustomerPasswordReset(t.ctx, { email: " SANA@example.com ", ip: "6.6.6.6" });
    expect(t.mailer.sent.filter((m) => m.kind === "customer-password-reset")).toHaveLength(1);
    await requestCustomerPasswordReset(t.ctx, { email: "ghost@example.com", ip: "6.6.6.6" });
    expect(t.mailer.sent.filter((m) => m.kind === "customer-password-reset")).toHaveLength(1);
  });

  it("sets the new password, signs every device out, confirms the email and burns the link", async () => {
    await requestCustomerPasswordReset(t.ctx, { email: SANA.email });
    const token = tokenFrom(lastMail(t, "customer-password-reset"));
    expect(await isCustomerResetTokenValid(t.ctx, token)).toBe(true);
    const NEW = "Another-Strong-Pass-42";
    expect((await resetCustomerPasswordWithToken(t.ctx, { token, password: NEW })).ok).toBe(true);
    expect(await resolveSession(t.ctx, "customer", t.token)).toBeNull();
    expect((await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "7.7.7.1" })).ok).toBe(false);
    expect((await loginCustomer(t.ctx, { email: SANA.email, password: NEW, ip: "7.7.7.2" })).ok).toBe(true);
    expect((await t.ctx.db.get("customers", t.customer.id))?.emailVerifiedAt).not.toBeNull();
    expect(await isCustomerResetTokenValid(t.ctx, token)).toBe(false);
    expect((await resetCustomerPasswordWithToken(t.ctx, { token, password: "Yet-Another-Pass-77" })).ok).toBe(false);
  });

  it("lifts a lockout, applies the password policy and expires after an hour", async () => {
    for (let i = 0; i < 5; i++) await loginCustomer(t.ctx, { email: SANA.email, password: "wrong", ip: `8.8.8.${i}` });
    await requestCustomerPasswordReset(t.ctx, { email: SANA.email });
    const token = tokenFrom(lastMail(t, "customer-password-reset"));
    expect(await resetCustomerPasswordWithToken(t.ctx, { token, password: "short" })).toMatchObject({ ok: false, field: "password" });
    expect(await isCustomerResetTokenValid(t.ctx, token)).toBe(true); // a rejected password does not burn the link
    expect((await resetCustomerPasswordWithToken(t.ctx, { token, password: "Fresh-Start-Pass-5" })).ok).toBe(true);
    expect((await loginCustomer(t.ctx, { email: SANA.email, password: "Fresh-Start-Pass-5", ip: "8.8.8.99" })).ok).toBe(true);
    await requestCustomerPasswordReset(t.ctx, { email: SANA.email });
    const late = tokenFrom(lastMail(t, "customer-password-reset"));
    t.clock.advance(61 * MINUTE);
    expect(await isCustomerResetTokenValid(t.ctx, late)).toBe(false);
  });

  it("limits reset requests per email", async () => {
    for (let i = 0; i < 6; i++) await requestCustomerPasswordReset(t.ctx, { email: SANA.email, ip: `9.9.9.${i}` });
    expect(t.mailer.sent.filter((m) => m.kind === "customer-password-reset")).toHaveLength(3);
  });
});

describe("changing the password", () => {
  it("needs the current password, enforces the policy and signs the other devices out", async () => {
    const t = await setup();
    const other = await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "1.2.3.4" });
    if (!other.ok) throw new Error("login failed");
    const mine = (await resolveSession(t.ctx, "customer", t.token))!;
    expect(await changeCustomerPassword(t.ctx, t.customer.id, { current: "wrong", next: "A-Brand-New-Pass-3", keepSessionId: mine.id })).toMatchObject({ ok: false, field: "current" });
    expect(await changeCustomerPassword(t.ctx, t.customer.id, { current: STRONG, next: "short", keepSessionId: mine.id })).toMatchObject({ ok: false, field: "next" });
    expect(await changeCustomerPassword(t.ctx, t.customer.id, { current: STRONG, next: STRONG, keepSessionId: mine.id })).toMatchObject({ ok: false, field: "next" });
    expect((await changeCustomerPassword(t.ctx, t.customer.id, { current: STRONG, next: "A-Brand-New-Pass-3", keepSessionId: mine.id })).ok).toBe(true);
    expect(await resolveSession(t.ctx, "customer", t.token)).not.toBeNull();
    expect(await resolveSession(t.ctx, "customer", other.token)).toBeNull();
  });

  it("counts wrong current passwords towards the lockout", async () => {
    const t = await setup();
    for (let i = 0; i < 5; i++) await changeCustomerPassword(t.ctx, t.customer.id, { current: "wrong", next: "A-Brand-New-Pass-3" });
    const r = await changeCustomerPassword(t.ctx, t.customer.id, { current: STRONG, next: "A-Brand-New-Pass-3" });
    expect(r.ok === false && r.error).toMatch(/Too many/);
  });
});

describe("profile, addresses and wishlist", () => {
  let t: Setup;
  beforeEach(async () => (t = await setup()));
  const home = { label: "Home", fullName: "Sana Malik", phone: "0300 1234567", line1: "House 12, Street 4, DHA", line2: "", city: "Lahore", province: "Punjab", postalCode: "54000", isDefault: false };

  it("updates the name and phone and keeps the newsletter list in step", async () => {
    const r = await updateProfile(t.ctx, t.customer.id, { name: "Sana M.", phone: "+92 321 7654321", newsletter: true });
    expect(r.ok && r.customer).toMatchObject({ name: "Sana M.", phone: "03217654321", newsletter: true });
    expect(await t.ctx.db.findOne("subscribers", { email: SANA.email })).toMatchObject({ unsubscribedAt: null });
    await updateProfile(t.ctx, t.customer.id, { name: "Sana M.", phone: "", newsletter: false });
    expect((await t.ctx.db.findOne("subscribers", { email: SANA.email }))?.unsubscribedAt).not.toBeNull();
    expect(await updateProfile(t.ctx, t.customer.id, { name: "S", phone: "", newsletter: false })).toMatchObject({ ok: false, field: "name" });
    expect(await updateProfile(t.ctx, t.customer.id, { name: "Sana", phone: "12", newsletter: false })).toMatchObject({ ok: false, field: "phone" });
  });

  it("makes the first address the default and moves the default when asked", async () => {
    const a = await saveAddress(t.ctx, t.customer.id, home);
    expect(a.ok && a.addresses.map((x) => x.isDefault)).toEqual([true]);
    const b = await saveAddress(t.ctx, t.customer.id, { ...home, label: "Office", line1: "Plot 9, Blue Area", city: "Islamabad", province: "Islamabad Capital Territory", isDefault: true });
    expect(b.ok && b.addresses.map((x) => [x.label, x.isDefault])).toEqual([["Home", false], ["Office", true]]);
    const homeId = b.ok ? b.addresses[0].id : "";
    const c = await makeDefaultAddress(t.ctx, t.customer.id, homeId);
    expect(c.ok && c.addresses.map((x) => x.isDefault)).toEqual([true, false]);
    const d = await removeAddress(t.ctx, t.customer.id, homeId);
    expect(d.ok && d.addresses.map((x) => [x.label, x.isDefault])).toEqual([["Office", true]]);
  });

  it("edits an address in place and refuses somebody else's id, bad data and too many addresses", async () => {
    const a = await saveAddress(t.ctx, t.customer.id, home);
    const id = a.ok ? a.addresses[0].id : "";
    const edited = await saveAddress(t.ctx, t.customer.id, { ...home, id, line1: "House 99, Street 1, DHA" });
    expect(edited.ok && edited.addresses).toHaveLength(1);
    expect(edited.ok && edited.addresses[0].line1).toBe("House 99, Street 1, DHA");
    expect(await saveAddress(t.ctx, t.customer.id, { ...home, id: "adr_nope" })).toMatchObject({ ok: false });
    expect(await saveAddress(t.ctx, t.customer.id, { ...home, phone: "1" })).toMatchObject({ ok: false, field: "phone" });
    expect(await saveAddress(t.ctx, t.customer.id, { ...home, city: "" })).toMatchObject({ ok: false, field: "city" });
    for (let i = 0; i < 9; i++) await saveAddress(t.ctx, t.customer.id, { ...home, label: `Place ${i}` });
    expect(await saveAddress(t.ctx, t.customer.id, home)).toMatchObject({ ok: false });
  });

  it("merges a hearted list on sign-in without duplicates, toggles and clears", async () => {
    expect(await mergeWishlist(t.ctx, t.customer.id, ["red-flag", "black-flag", "red-flag", 42, "", null])).toEqual(["red-flag", "black-flag"]);
    expect(await mergeWishlist(t.ctx, t.customer.id, ["black-flag", "pink-flag"])).toEqual(["red-flag", "black-flag", "pink-flag"]);
    expect(await toggleWishlist(t.ctx, t.customer.id, "black-flag")).toEqual(["red-flag", "pink-flag"]);
    expect(await toggleWishlist(t.ctx, t.customer.id, "black-flag")).toEqual(["red-flag", "pink-flag", "black-flag"]);
    await clearWishlist(t.ctx, t.customer.id);
    expect((await t.ctx.db.get("customers", t.customer.id))?.wishlist).toEqual([]);
    expect(await mergeWishlist(t.ctx, "cus_missing", ["x"])).toEqual([]);
  });

  it("sets a heart idempotently, so a repeated or late request cannot undo the last tap", async () => {
    expect(await setWishlisted(t.ctx, t.customer.id, "red-flag", true)).toEqual(["red-flag"]);
    expect(await setWishlisted(t.ctx, t.customer.id, "red-flag", true)).toEqual(["red-flag"]);
    expect(await setWishlisted(t.ctx, t.customer.id, "black-flag", true)).toEqual(["red-flag", "black-flag"]);
    expect(await setWishlisted(t.ctx, t.customer.id, "red-flag", false)).toEqual(["black-flag"]);
    expect(await setWishlisted(t.ctx, t.customer.id, "red-flag", false)).toEqual(["black-flag"]);
    expect(await setWishlisted(t.ctx, t.customer.id, "", true)).toEqual(["black-flag"]);
    expect(await setWishlisted(t.ctx, "cus_missing", "x", true)).toEqual([]);
  });

  it("caps the wishlist", async () => {
    const many = Array.from({ length: 150 }, (_, i) => `p${i}`);
    expect(await mergeWishlist(t.ctx, t.customer.id, many)).toHaveLength(100);
  });
});

describe("deleting the account", () => {
  it("needs the password, removes the account and every session, keeps the orders", async () => {
    const t = await setup();
    await t.ctx.db.insert("orders", { id: "ord_1", number: "BD-10241", customerId: t.customer.id } as never);
    expect(await deleteCustomerAccount(t.ctx, t.customer.id, "wrong")).toMatchObject({ ok: false, field: "password" });
    expect(await t.ctx.db.get("customers", t.customer.id)).not.toBeNull();
    expect((await deleteCustomerAccount(t.ctx, t.customer.id, STRONG)).ok).toBe(true);
    expect(await t.ctx.db.get("customers", t.customer.id)).toBeNull();
    expect(await resolveSession(t.ctx, "customer", t.token)).toBeNull();
    expect((await t.ctx.db.get("orders", "ord_1"))?.customerId).toBeNull();
    expect((await loginCustomer(t.ctx, { email: SANA.email, password: STRONG, ip: "1.1.9.9" })).ok).toBe(false);
    // the email can be used for a new account afterwards
    expect((await registerCustomer(t.ctx, { ...SANA, ip: "1.1.9.8" })).ok).toBe(true);
  });
});
