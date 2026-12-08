import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_COST, setPasswordCostForTests, validatePassword, verifyPassword } from "@/server/auth/password";
import { resolveSession } from "@/server/auth/session";
import { listAudit } from "@/server/services/audit";
import {
  changeStaffPassword,
  createOwner,
  getStaff,
  inviteStaff,
  isStaffResetTokenValid,
  loginStaff,
  logoutAudit,
  renameSelf,
  requestStaffPasswordReset,
  resetStaffPasswordWithToken,
  setStaffPasswordByEmail,
  staffActor,
  updateStaff,
} from "@/server/services/staff";
import { createTestContext, MINUTE, STRONG } from "../helpers";

const OWNER = { email: "owner@baddie.pk", name: "Owen Owner", password: STRONG };
const NEXT_PASSWORD = "Another-Strong-Pass-42";
const tokenFrom = (mail: { text: string }) => /token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];

async function setup() {
  const t = await createTestContext();
  const created = await createOwner(t.ctx, OWNER);
  if (!created.ok) throw new Error(created.error);
  return { ...t, owner: created.staff, actor: staffActor(created.staff) };
}
type Shop = Awaited<ReturnType<typeof setup>>;

async function signIn(t: Shop, password = STRONG, ip = "1.1.1.1") {
  const r = await loginStaff(t.ctx, { email: OWNER.email, password, ip });
  if (!r.ok) throw new Error(r.error);
  return r;
}

describe("resetting a password from the command line (npm run admin:reset)", () => {
  let t: Shop;
  beforeEach(async () => (t = await setup()));

  it("sets the password, signs the person out everywhere, lifts a lockout and switches the account back on", async () => {
    const before = await signIn(t);
    for (let i = 0; i < 5; i++) await loginStaff(t.ctx, { email: OWNER.email, password: "wrong-password-wrong", ip: `7.7.7.${i}` });
    expect(await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "8.8.8.8" })).toMatchObject({ ok: false }); // locked out
    await t.ctx.db.update("staff", t.owner.id, { disabled: true, mustChangePassword: true });

    const result = await setStaffPasswordByEmail(t.ctx, { email: " OWNER@baddie.pk ", password: NEXT_PASSWORD });
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.staff).toMatchObject({ id: t.owner.id, disabled: false, mustChangePassword: false });
    expect(JSON.stringify(result.staff)).not.toMatch(/passwordHash|scrypt/);

    expect(await resolveSession(t.ctx, "staff", before.token)).toBeNull();
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: NEXT_PASSWORD, ip: "8.8.8.8" })).ok).toBe(true);
    expect(await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "8.8.8.9" })).toMatchObject({ ok: false });
  });

  it("is written to the audit log as the command line, never with the password", async () => {
    await setStaffPasswordByEmail(t.ctx, { email: OWNER.email, password: NEXT_PASSWORD });
    const { rows } = await listAudit(t.ctx.db, { actionPrefix: "staff.password.cli" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorKind: "system", actorLabel: "Command line", entityId: t.owner.id });
    expect(JSON.stringify(rows)).not.toContain(NEXT_PASSWORD);
  });

  it("refuses an unknown address and a weak password, and changes nothing", async () => {
    const unknown = await setStaffPasswordByEmail(t.ctx, { email: "nobody@baddie.pk", password: NEXT_PASSWORD });
    expect(unknown).toMatchObject({ ok: false });
    if (!unknown.ok) expect(unknown.error).toContain("nobody@baddie.pk");
    expect(await setStaffPasswordByEmail(t.ctx, { email: OWNER.email, password: "short" })).toMatchObject({ ok: false, field: "password" });
    expect(await setStaffPasswordByEmail(t.ctx, { email: OWNER.email, password: "owen-owner-owen-owner" })).toMatchObject({ ok: false, field: "password" });
    expect((await loginStaff(t.ctx, { email: OWNER.email, password: STRONG, ip: "2.2.2.2" })).ok).toBe(true);
    expect((await listAudit(t.ctx.db, { actionPrefix: "staff.password.cli" })).rows).toHaveLength(0);
  });
});

describe("signing in and out", () => {
  let t: Shop;
  beforeEach(async () => (t = await setup()));
  afterEach(() => setPasswordCostForTests({ N: 1024, r: 8, p: 1 }));

  it("upgrades an old password hash to the current cost while the password is in hand", async () => {
    const before = (await t.ctx.db.get("staff", t.owner.id))!.passwordHash;
    expect(before).toMatch(/^scrypt\$1024\$8\$1\$/);
    setPasswordCostForTests({ N: 2048, r: 8, p: 1 });
    await signIn(t);
    const after = (await t.ctx.db.get("staff", t.owner.id))!.passwordHash;
    expect(after).toMatch(/^scrypt\$2048\$8\$1\$/);
    expect(await verifyPassword(STRONG, after)).toBe(true);
  });

  it("keeps the hash when it is already as strong as required", async () => {
    const before = (await t.ctx.db.get("staff", t.owner.id))!.passwordHash;
    await signIn(t);
    expect((await t.ctx.db.get("staff", t.owner.id))!.passwordHash).toBe(before);
  });

  it("records a sign-out in the audit log", async () => {
    await logoutAudit(t.ctx, t.owner, "5.5.5.5");
    const { rows } = await listAudit(t.ctx.db, { actionPrefix: "auth.logout" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: t.owner.id, summary: "Signed out", ip: "5.5.5.5" });
  });

  it("the password cost can be changed in tests but never in production", () => {
    expect(() => setPasswordCostForTests(null)).not.toThrow(); // back to the real cost
    setPasswordCostForTests({ N: 1024, r: 8, p: 1 });
    vi.stubEnv("NODE_ENV", "production");
    try {
      expect(() => setPasswordCostForTests({ N: 2, r: 1, p: 1 })).toThrow(/production/);
    } finally {
      vi.unstubAllEnvs();
    }
    expect(DEFAULT_COST.N).toBeGreaterThanOrEqual(32768);
  });

  it("will not accept a first name as a password", () => {
    expect(validatePassword("Bartholomew", { min: 8, name: "Bartholomew Smith" })).toBe("Your password should not be your name.");
    expect(validatePassword("bartholomew", { min: 8, name: "Bartholomew Smith" })).toBe("Your password should not be your name.");
    expect(validatePassword("Bartholomew-1", { min: 8, name: "Bartholomew Smith" })).toBeNull();
    expect(validatePassword("Ann", { min: 3, name: "Ann Lee" })).toBeNull(); // names under four letters are not checked
  });
});

describe("changing a password", () => {
  let t: Shop;
  beforeEach(async () => (t = await setup()));

  it("will not accept the password already in use", async () => {
    const r = await changeStaffPassword(t.ctx, t.owner, { current: STRONG, next: STRONG });
    expect(r).toMatchObject({ ok: false, field: "next" });
  });

  it("asks a person whose account is gone or switched off to sign in again", async () => {
    const colleague = await inviteStaff(t.ctx, t.actor, { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!colleague.ok) throw new Error(colleague.error);
    await t.ctx.db.update("staff", colleague.staff.id, { disabled: true });
    expect(await changeStaffPassword(t.ctx, colleague.staff, { current: "x", next: NEXT_PASSWORD })).toEqual({ ok: false, error: "Please sign in again." });
    await t.ctx.db.delete("staff", colleague.staff.id);
    expect(await changeStaffPassword(t.ctx, colleague.staff, { current: "x", next: NEXT_PASSWORD })).toEqual({ ok: false, error: "Please sign in again." });
  });
});

describe("the emailed reset link", () => {
  let t: Shop;
  beforeEach(async () => {
    t = await setup();
    await requestStaffPasswordReset(t.ctx, { email: OWNER.email, ip: "3.3.3.3" });
  });
  const token = () => tokenFrom(t.mailer.sent[0]);

  it("stays valid after a weak password is refused, so the person can try again", async () => {
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: "short" })).toMatchObject({ ok: false, field: "password" });
    expect(await isStaffResetTokenValid(t.ctx, token())).toBe(true);
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: NEXT_PASSWORD })).toEqual({ ok: true });
    expect(await isStaffResetTokenValid(t.ctx, token())).toBe(false);
  });

  it("cannot be used twice, and a made-up link is just as dead", async () => {
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: NEXT_PASSWORD })).toEqual({ ok: true });
    const expired = { ok: false, error: "This link has expired or has already been used. Request a new one." };
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: "Yet-Another-Pass-77" })).toEqual(expired);
    expect(await resetStaffPasswordWithToken(t.ctx, { token: "not-a-real-token", password: NEXT_PASSWORD })).toEqual(expired);
    expect(await resetStaffPasswordWithToken(t.ctx, { token: "", password: NEXT_PASSWORD })).toEqual(expired);
    expect(await isStaffResetTokenValid(t.ctx, null)).toBe(false);
    expect(await isStaffResetTokenValid(t.ctx, undefined)).toBe(false);
  });

  it("stops working when the account is switched off or removed after it was sent", async () => {
    const expired = { ok: false, error: "This link has expired or has already been used. Request a new one." };
    await t.ctx.db.update("staff", t.owner.id, { disabled: true });
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: NEXT_PASSWORD })).toEqual(expired);
    await t.ctx.db.delete("staff", t.owner.id);
    expect(await resetStaffPasswordWithToken(t.ctx, { token: token(), password: NEXT_PASSWORD })).toEqual(expired);
  });

  it("is gone an hour later, even if it was never used", async () => {
    t.clock.advance(61 * MINUTE);
    expect(await isStaffResetTokenValid(t.ctx, token())).toBe(false);
  });
});

describe("looking up and editing accounts", () => {
  let t: Shop;
  let colleagueId: string;
  beforeEach(async () => {
    t = await setup();
    const invited = await inviteStaff(t.ctx, t.actor, { name: "Mia Manager", email: "mia@baddie.pk", role: "manager" });
    if (!invited.ok) throw new Error(invited.error);
    colleagueId = invited.staff.id;
  });

  it("looks an account up without ever exposing the password hash", async () => {
    const found = await getStaff(t.ctx, colleagueId);
    expect(found).toMatchObject({ email: "mia@baddie.pk", role: "manager", mustChangePassword: true });
    expect(JSON.stringify(found)).not.toMatch(/passwordHash|scrypt/);
    expect(await getStaff(t.ctx, "stf_missing")).toBeNull();
  });

  it("renames a colleague, tidying the name, and notes it in the audit log", async () => {
    const r = await updateStaff(t.ctx, t.actor, colleagueId, { name: "  Mia  M. Manager " });
    expect(r).toMatchObject({ ok: true, staff: { name: "Mia  M. Manager" } });
    const { rows } = await listAudit(t.ctx.db, { entity: "staff", entityId: colleagueId, actionPrefix: "staff.update" });
    expect(rows).toHaveLength(1);
    expect(rows[0].summary).toContain("name → ");
  });

  it("does nothing, and writes nothing, when nothing changes", async () => {
    const before = (await listAudit(t.ctx.db, { actionPrefix: "staff.update" })).total;
    expect(await updateStaff(t.ctx, t.actor, colleagueId, {})).toMatchObject({ ok: true });
    expect(await updateStaff(t.ctx, t.actor, colleagueId, { role: "manager", disabled: false })).toMatchObject({ ok: true });
    expect((await listAudit(t.ctx.db, { actionPrefix: "staff.update" })).total).toBe(before);
  });

  it("refuses an unknown account, an empty name and a role that does not exist", async () => {
    expect(await updateStaff(t.ctx, t.actor, "stf_missing", { name: "Someone" })).toMatchObject({ ok: false });
    expect(await updateStaff(t.ctx, t.actor, colleagueId, { name: " " })).toMatchObject({ ok: false, field: "name" });
    expect(await updateStaff(t.ctx, t.actor, colleagueId, { name: "x".repeat(81) })).toMatchObject({ ok: false, field: "name" });
    expect(await updateStaff(t.ctx, t.actor, colleagueId, { role: "wizard" as never })).toMatchObject({ ok: false, field: "role" });
    expect((await getStaff(t.ctx, colleagueId))?.role).toBe("manager");
  });

  it("lets a person change their own name, and only that", async () => {
    const r = await renameSelf(t.ctx, t.owner, "  Owen  O. Owner  ");
    expect(r).toMatchObject({ ok: true, staff: { name: "Owen  O. Owner" } });
    expect((await getStaff(t.ctx, t.owner.id))?.name).toBe("Owen  O. Owner");
    const { rows } = await listAudit(t.ctx.db, { actionPrefix: "staff.rename" });
    expect(rows).toHaveLength(1);
    expect(rows[0].summary).toContain("Owen Owner");
  });

  it("does not record a rename that changes nothing, and refuses an empty name", async () => {
    expect(await renameSelf(t.ctx, t.owner, t.owner.name)).toMatchObject({ ok: true });
    expect(await renameSelf(t.ctx, t.owner, "")).toMatchObject({ ok: false, field: "name" });
    expect(await renameSelf(t.ctx, t.owner, "A")).toMatchObject({ ok: false, field: "name" });
    expect((await listAudit(t.ctx.db, { actionPrefix: "staff.rename" })).total).toBe(0);
  });

  it("checks the details of a new owner", async () => {
    const fresh = await createTestContext();
    expect(await createOwner(fresh.ctx, { email: "not-an-email", name: "Owen", password: STRONG })).toMatchObject({ ok: false });
    expect(await createOwner(fresh.ctx, { email: "a@baddie.pk", name: "", password: STRONG })).toMatchObject({ ok: false });
    expect(await createOwner(fresh.ctx, { email: "a@baddie.pk", name: "Owen", password: "weak" })).toMatchObject({ ok: false, field: "password" });
    const ok = await createOwner(fresh.ctx, { email: " A@Baddie.PK ", name: "Owen", password: STRONG, mustChangePassword: true });
    expect(ok).toMatchObject({ ok: true, staff: { email: "a@baddie.pk", role: "owner", mustChangePassword: true } });
  });
});
