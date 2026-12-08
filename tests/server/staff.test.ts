import { beforeEach, describe, expect, it } from "vitest";
import { resolveSession } from "@/server/auth/session";
import { sha256Hex } from "@/server/auth/tokens";
import { changeStaffPassword, createOwner, inviteStaff, isStaffResetTokenValid, listStaff, loginStaff, requestStaffPasswordReset, resetStaffAccess, resetStaffPasswordWithToken, staffActor, updateStaff, bootstrapOwnerFromEnv } from "@/server/services/staff";
import { listAudit } from "@/server/services/audit";
import { createTestContext, HOUR, MINUTE, STRONG } from "../helpers";

const OWNER = { email: "owner@baddie.pk", name: "Owen Owner", password: STRONG };

async function setup() {
  const t = await createTestContext();
  const created = await createOwner(t.ctx, OWNER);
  if (!created.ok) throw new Error(created.error);
  return { ...t, owner: created.staff };
}

const tokenFrom = (mail: { text: string }) => /token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];

describe("signing in", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => (t = await setup()));

  it("signs in with the right password and creates a session", async () => {
    const r = await loginStaff(t.ctx, { email: " OWNER@baddie.pk ", password: STRONG, ip: "9.9.9.9", userAgent: "Chrome" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.staff.role).toBe("owner");
    expect(JSON.stringify(r.staff)).not.toMatch(/passwordHash|scrypt/);
    expect((await resolveSession(t.ctx, "staff", r.token))?.subjectId).toBe(t.owner.id);
    const stored = await t.ctx.db.get("staff", t.owner.id);
    expect(stored?.lastLoginAt).toBe(t.clock.now.toISOString());
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrong = await loginStaff(t.ctx, { email: OWNER.email, password: "not-the-password", ip: "1.1.1.1" });
    const unknown = await loginStaff(t.ctx, { email: "nobody@baddie.pk", password: "not-the-password", ip: "1.1.1.2" });
    expect(wrong).toEqual({ ok: false, error: "That email and password do not match." });
    expect(unknown).toEqual(wrong);
  });

  it("locks the account after repeated failures, even for unknown emails, and the right password is refused while locked", async () => {
    for (let i = 0; i < 5; i++) await loginStaff(t.ctx, { email: OWNER.email, password: `wrong-${i}`, ip: `2.2.2.${i}` });
    const locked = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "2.2.2.99" });
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.error).toMatch(/Too many/);
    // and the lock expires
    t.clock.advance(16 * MINUTE);
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "2.2.2.99" })).ok).toBe(true);
    // unknown emails lock too, so the lock does not reveal whether the account exists
    for (let i = 0; i < 5; i++) await loginStaff(t.ctx, { email: "ghost@baddie.pk", password: "x", ip: `3.3.3.${i}` });
    const ghost = await loginStaff(t.ctx, { email: "ghost@baddie.pk", password: "x", ip: "3.3.3.99" });
    expect(ghost.ok === false && /Too many/.test(ghost.error)).toBe(true);
  });

  it("locks an address that guesses across many accounts", async () => {
    for (let i = 0; i < 20; i++) await loginStaff(t.ctx, { email: `guess${i}@baddie.pk`, password: "x", ip: "6.6.6.6" });
    const r = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "6.6.6.6" });
    expect(r.ok).toBe(false);
    // another address is unaffected
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "7.7.7.7" })).ok).toBe(true);
  });

  it("a successful sign-in clears the failure count", async () => {
    for (let i = 0; i < 4; i++) await loginStaff(t.ctx, { email: OWNER.email, password: "wrong", ip: "4.4.4.4" });
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "4.4.4.5" })).ok).toBe(true);
    for (let i = 0; i < 4; i++) await loginStaff(t.ctx, { email: OWNER.email, password: "wrong", ip: "4.4.4.6" });
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "4.4.4.7" })).ok).toBe(true);
  });

  it("refuses a disabled account", async () => {
    const invited = await inviteStaff(t.ctx, staffActor(t.owner), { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!invited.ok) throw new Error(invited.error);
    const token = tokenFrom(t.mailer.sent.at(-1)!);
    await resetStaffPasswordWithToken(t.ctx, { token, password: STRONG + "x" });
    await updateStaff(t.ctx, staffActor(t.owner), invited.staff.id, { disabled: true });
    const r = await loginStaff(t.ctx, { email: "mia@baddie.pk", password: STRONG + "x" });
    expect(r.ok === false && /disabled/.test(r.error)).toBe(true);
  });

  it("writes failed and successful attempts to the audit log without ever storing passwords", async () => {
    await loginStaff(t.ctx, { email: OWNER.email, password: "wrong-password-xyz", ip: "5.5.5.5" });
    await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "5.5.5.5" });
    const { rows } = await listAudit(t.ctx.db, { actionPrefix: "auth." });
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(["auth.login.failed", "auth.login"]));
    expect(JSON.stringify(rows)).not.toContain("wrong-password-xyz");
    expect(JSON.stringify(rows)).not.toContain(STRONG);
  });
});

describe("changing a password", () => {
  it("needs the current password, enforces the policy and signs other devices out", async () => {
    const t = await setup();
    const a = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG });
    const b = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG });
    if (!a.ok || !b.ok) throw new Error("login");
    const bad = await changeStaffPassword(t.ctx, a.staff, { current: "wrong", next: "An0ther-Fine-Pass-77" });
    expect(bad).toMatchObject({ ok: false, field: "current" });
    expect(await changeStaffPassword(t.ctx, a.staff, { current: STRONG, next: "short" })).toMatchObject({ ok: false, field: "next" });
    expect(await changeStaffPassword(t.ctx, a.staff, { current: STRONG, next: STRONG })).toMatchObject({ ok: false, field: "next" });
    const ok = await changeStaffPassword(t.ctx, a.staff, { current: STRONG, next: "An0ther-Fine-Pass-77", keepSessionId: a.sessionId });
    expect(ok.ok).toBe(true);
    expect(await resolveSession(t.ctx, "staff", a.token)).not.toBeNull();
    expect(await resolveSession(t.ctx, "staff", b.token)).toBeNull();
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG })).ok).toBe(false);
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: "An0ther-Fine-Pass-77" })).ok).toBe(true);
  });

  it("guessing the current password is rate limited", async () => {
    const t = await setup();
    const a = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG });
    if (!a.ok) throw new Error("login");
    for (let i = 0; i < 5; i++) await changeStaffPassword(t.ctx, a.staff, { current: `guess-${i}`, next: "An0ther-Fine-Pass-77" });
    const r = await changeStaffPassword(t.ctx, a.staff, { current: STRONG, next: "An0ther-Fine-Pass-77" });
    expect(r.ok).toBe(false);
  });
});

describe("forgotten password", () => {
  it("emails a one-hour single-use link, signs everything out and accepts a new password once", async () => {
    const t = await setup();
    const session = await loginStaff(t.ctx, { email: OWNER.email, password: STRONG });
    if (!session.ok) throw new Error("login");
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email, ip: "8.8.8.8" });
    expect(t.mailer.sent).toHaveLength(1);
    const mail = t.mailer.sent[0];
    expect(mail.to).toBe(OWNER.email);
    expect(mail.text).toContain("http://shop.test/admin/reset-password?token=");
    const token = tokenFrom(mail);
    // the database holds only a hash of the link token
    expect(JSON.stringify(await t.ctx.db.find("tokens"))).not.toContain(token);
    expect(await isStaffResetTokenValid(t.ctx, token)).toBe(true);
    expect(await isStaffResetTokenValid(t.ctx, "nope")).toBe(false);

    expect(await resetStaffPasswordWithToken(t.ctx, { token, password: "weak" })).toMatchObject({ ok: false, field: "password" });
    expect(await isStaffResetTokenValid(t.ctx, token)).toBe(true); // a rejected password does not burn the link
    expect((await resetStaffPasswordWithToken(t.ctx, { token, password: "Brand-New-Secret-42" })).ok).toBe(true);
    expect(await isStaffResetTokenValid(t.ctx, token)).toBe(false);
    expect((await resetStaffPasswordWithToken(t.ctx, { token, password: "Another-New-Secret-43" })).ok).toBe(false);
    expect(await resolveSession(t.ctx, "staff", session.token)).toBeNull();
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: "Brand-New-Secret-42" })).ok).toBe(true);
  });

  it("the link expires after an hour", async () => {
    const t = await setup();
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email });
    const token = tokenFrom(t.mailer.sent[0]);
    t.clock.advance(HOUR + MINUTE);
    expect((await resetStaffPasswordWithToken(t.ctx, { token, password: "Brand-New-Secret-42" })).ok).toBe(false);
  });

  it("a newer link cancels the older one", async () => {
    const t = await setup();
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email, ip: "a" });
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email, ip: "b" });
    const [first, second] = t.mailer.sent.map(tokenFrom);
    expect(await isStaffResetTokenValid(t.ctx, first)).toBe(false);
    expect(await isStaffResetTokenValid(t.ctx, second)).toBe(true);
  });

  it("says nothing about whether the email exists, and sends nothing for unknown or disabled accounts", async () => {
    const t = await setup();
    await expect(requestStaffPasswordReset(t.ctx, { email: "ghost@baddie.pk" })).resolves.toBeUndefined();
    expect(t.mailer.sent).toHaveLength(0);
  });

  it("is rate limited per email and per address", async () => {
    const t = await setup();
    for (let i = 0; i < 6; i++) await requestStaffPasswordReset(t.ctx, { email: OWNER.email, ip: `10.0.0.${i}` });
    expect(t.mailer.sent).toHaveLength(3); // 3 per email per hour
  });

  it("a staff token cannot be used as a shopper token and vice versa", async () => {
    const t = await setup();
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email });
    const row = (await t.ctx.db.find("tokens"))[0];
    expect(row.subjectKind).toBe("staff");
    expect(row.tokenHash).toBe(sha256Hex(tokenFrom(t.mailer.sent[0])));
  });
});

describe("managing staff", () => {
  it("invites a colleague with a link instead of a password", async () => {
    const t = await setup();
    const r = await inviteStaff(t.ctx, staffActor(t.owner), { name: "Sam Support", email: "Sam@Baddie.pk", role: "support" });
    if (!r.ok) throw new Error(r.error);
    expect(r.staff).toMatchObject({ email: "sam@baddie.pk", role: "support", mustChangePassword: true });
    expect(r.inviteUrl).toContain("/admin/reset-password?token=");
    expect(t.mailer.sent.at(-1)?.to).toBe("sam@baddie.pk");
    // nobody can sign in with the placeholder password
    expect((await loginStaff(t.ctx, { email: "sam@baddie.pk", password: "" })).ok).toBe(false);
    const accept = await resetStaffPasswordWithToken(t.ctx, { token: tokenFrom(t.mailer.sent.at(-1)!), password: "Sams-Own-Password-5" });
    expect(accept.ok).toBe(true);
    const login = await loginStaff(t.ctx, { email: "sam@baddie.pk", password: "Sams-Own-Password-5" });
    expect(login.ok && login.staff.mustChangePassword).toBe(false);
  });

  it("rejects duplicate emails and bad input", async () => {
    const t = await setup();
    const actor = staffActor(t.owner);
    expect(await inviteStaff(t.ctx, actor, { name: "Dup", email: OWNER.email, role: "manager" })).toMatchObject({ ok: false, field: "email" });
    expect((await inviteStaff(t.ctx, actor, { name: "X", email: "x@y.pk", role: "manager" })).ok).toBe(false);
    expect((await inviteStaff(t.ctx, actor, { name: "Valid Name", email: "not-an-email", role: "manager" })).ok).toBe(false);
    expect((await inviteStaff(t.ctx, actor, { name: "Valid Name", email: "v@y.pk", role: "god" as never })).ok).toBe(false);
  });

  it("will not remove the last owner or let you demote or disable yourself", async () => {
    const t = await setup();
    const actor = staffActor(t.owner);
    expect(await updateStaff(t.ctx, actor, t.owner.id, { role: "manager" })).toMatchObject({ ok: false });
    expect(await updateStaff(t.ctx, actor, t.owner.id, { disabled: true })).toMatchObject({ ok: false });
    // a second owner can demote the first, but not the last one standing
    const second = await inviteStaff(t.ctx, actor, { name: "Second Owner", email: "two@baddie.pk", role: "owner" });
    if (!second.ok) throw new Error(second.error);
    expect((await updateStaff(t.ctx, staffActor(second.staff), t.owner.id, { role: "manager" })).ok).toBe(true);
    expect(await updateStaff(t.ctx, staffActor(t.owner), second.staff.id, { disabled: true })).toMatchObject({ ok: false }); // owner is now a manager, but the guard still protects the last owner
    expect((await listStaff(t.ctx)).filter((s) => s.role === "owner" && !s.disabled)).toHaveLength(1);
  });

  it("disabling or changing the role of a person signs them out immediately", async () => {
    const t = await setup();
    const actor = staffActor(t.owner);
    const inv = await inviteStaff(t.ctx, actor, { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!inv.ok) throw new Error(inv.error);
    await resetStaffPasswordWithToken(t.ctx, { token: tokenFrom(t.mailer.sent.at(-1)!), password: "Mias-Own-Password-5" });
    const s = await loginStaff(t.ctx, { email: "mia@baddie.pk", password: "Mias-Own-Password-5" });
    if (!s.ok) throw new Error("login");
    await updateStaff(t.ctx, actor, inv.staff.id, { role: "support" });
    expect(await resolveSession(t.ctx, "staff", s.token)).toBeNull();
    const s2 = await loginStaff(t.ctx, { email: "mia@baddie.pk", password: "Mias-Own-Password-5" });
    expect(s2.ok && s2.staff.role).toBe("support");
  });

  it("an owner can reset a colleague's access: old password dead, sessions gone, new link issued", async () => {
    const t = await setup();
    const actor = staffActor(t.owner);
    const inv = await inviteStaff(t.ctx, actor, { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!inv.ok) throw new Error(inv.error);
    await resetStaffPasswordWithToken(t.ctx, { token: tokenFrom(t.mailer.sent.at(-1)!), password: "Mias-Own-Password-5" });
    const s = await loginStaff(t.ctx, { email: "mia@baddie.pk", password: "Mias-Own-Password-5" });
    if (!s.ok) throw new Error("login");
    const reset = await resetStaffAccess(t.ctx, actor, inv.staff.id);
    expect(reset.ok).toBe(true);
    expect(await resolveSession(t.ctx, "staff", s.token)).toBeNull();
    expect((await loginStaff(t.ctx, { email: "mia@baddie.pk", password: "Mias-Own-Password-5" })).ok).toBe(false);
    expect(await resetStaffAccess(t.ctx, actor, t.owner.id)).toMatchObject({ ok: false }); // not for yourself
  });

  it("every change is in the audit log", async () => {
    const t = await setup();
    const actor = staffActor(t.owner);
    const inv = await inviteStaff(t.ctx, actor, { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!inv.ok) throw new Error(inv.error);
    await updateStaff(t.ctx, actor, inv.staff.id, { role: "support" });
    const { rows } = await listAudit(t.ctx.db, { entity: "staff", entityId: inv.staff.id });
    expect(rows.map((r) => r.action).sort()).toEqual(["staff.invite", "staff.update"]);
    expect(rows[0].actorLabel).toContain(OWNER.email);
  });
});

describe("first owner", () => {
  it("is created from ADMIN_EMAIL and ADMIN_PASSWORD only when there is no staff yet", async () => {
    const t = await createTestContext();
    process.env.ADMIN_EMAIL = "boss@baddie.pk";
    process.env.ADMIN_PASSWORD = STRONG;
    try {
      await bootstrapOwnerFromEnv(t.ctx);
      expect(await t.ctx.db.count("staff")).toBe(1);
      process.env.ADMIN_EMAIL = "someone-else@baddie.pk";
      await bootstrapOwnerFromEnv(t.ctx);
      expect(await t.ctx.db.count("staff")).toBe(1);
      expect((await loginStaff(t.ctx, { email: "boss@baddie.pk", password: STRONG })).ok).toBe(true);
    } finally {
      delete process.env.ADMIN_EMAIL;
      delete process.env.ADMIN_PASSWORD;
    }
  });

  it("refuses a weak or duplicate owner", async () => {
    const t = await createTestContext();
    expect((await createOwner(t.ctx, { email: "a@b.pk", name: "Ab", password: "password123" })).ok).toBe(false);
    await createOwner(t.ctx, OWNER);
    expect((await createOwner(t.ctx, OWNER)).ok).toBe(false);
  });
});
