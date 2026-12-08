import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/store-settings";
import { EMPTY_ADDRESS } from "@/lib/commerce/checkout";
import { createSession } from "@/server/auth/session";
import { listCustomers, sendCustomerResetLink, sendCustomerVerification, setCustomerDisabled, signOutCustomerEverywhere } from "@/server/services/admin/customers";
import { loadDashboard } from "@/server/services/admin/dashboard";
import { addSubscriber, deleteMessage, listMessages, listSubscribers, removeSubscriber, subscribersCsv, updateMessage } from "@/server/services/admin/inbox";
import { MAX_UPLOAD_BYTES, deleteMedia, listMedia, saveUpload } from "@/server/services/admin/media";
import { problemWithSettings, setupChecklist, updateSettings } from "@/server/services/admin/settings";
import { setOrderStatus } from "@/server/services/admin/orders";
import type { Actor } from "@/server/services/audit";
import { loadCatalog, loadSettings, toPublicSettings } from "@/server/services/catalog";
import { registerCustomer } from "@/server/services/customers";
import { submitContact, subscribeToNewsletter } from "@/server/services/engagement";
import { placeOrder } from "@/server/services/orders";
import { createTestContext, DAY, STRONG, type TestContext } from "../helpers";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "owner" };

/** A real 1x1... too small, so this builds a valid PNG header of the size asked for (the shop reads the header, not the pixels). */
function png(width: number, height: number, extra = 40): Buffer {
  const b = Buffer.alloc(33 + extra);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

describe("settings", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("changes part of the settings, keeps the rest, and the shop shows it", async () => {
    const r = await updateSettings(t.ctx, staff, { tagline: "Wear the warning, loudly.", freeShippingThreshold: 8000, announcement: { enabled: true, text: "Free delivery over {{freeShippingThreshold}}", href: "/shop" } });
    expect(r.ok).toBe(true);
    const catalog = await loadCatalog(t.ctx.db);
    expect(catalog.settings.tagline).toBe("Wear the warning, loudly.");
    expect(catalog.settings.freeShippingThreshold).toBe(8000);
    expect(catalog.settings.name).toBe("BADDIE");
    expect(catalog.settings.announcement.enabled).toBe(true);
  });

  it("cleans up settings saved while bank transfer existed: only cash on delivery is left, and no bank account reaches the public catalogue", async () => {
    const [cod] = DEFAULT_SETTINGS.payment;
    await t.ctx.db.update("settings", "store", {
      payment: [{ ...cod, enabled: false }, { id: "bank-transfer", label: "Bank transfer", blurb: "Pay by bank transfer.", detail: "See next page.", enabled: true }],
      bank: { bankName: "Meezan", accountTitle: "BADDIE Pvt Ltd", accountNumber: "0123456789", iban: "PK36MEZN0001230123456789" },
    } as never);
    const loaded = await loadSettings(t.ctx.db);
    expect(loaded.payment.map((p) => [p.id, p.enabled])).toEqual([["cod", true]]);
    expect(loaded).not.toHaveProperty("bank");
    const json = JSON.stringify((await loadCatalog(t.ctx.db)).settings);
    for (const secret of ["0123456789", "Meezan", "PK36MEZN", "bank-transfer", "BADDIE Pvt Ltd"]) expect(json, secret).not.toContain(secret);
    expect(toPublicSettings({ ...loaded, bank: { accountNumber: "0123456789" } } as never)).not.toHaveProperty("bank");
  });

  it("falls back to the default way to pay when an old record lists only ways that no longer exist", async () => {
    await t.ctx.db.update("settings", "store", { payment: [{ id: "bank-transfer", label: "Bank transfer", blurb: "", detail: "", enabled: true }] } as never);
    expect((await loadSettings(t.ctx.db)).payment).toEqual(DEFAULT_SETTINGS.payment);
  });

  it("saves new wording for cash on delivery and rewrites an old record without the bank account", async () => {
    await t.ctx.db.update("settings", "store", { bank: { bankName: "Meezan", accountTitle: "T", accountNumber: "0123456789", iban: "" } } as never);
    const [cod] = DEFAULT_SETTINGS.payment;
    expect((await updateSettings(t.ctx, staff, { payment: [{ ...cod, label: "Pay when it arrives", blurb: "Cash to the courier." }] })).ok).toBe(true);
    const stored = (await t.ctx.db.get("settings", "store"))!;
    expect(stored.payment).toEqual([{ ...cod, label: "Pay when it arrives", blurb: "Cash to the courier." }]);
    expect(JSON.stringify(stored)).not.toContain("0123456789");
  });

  it("writes the names of what changed to the audit log, never the values", async () => {
    await updateSettings(t.ctx, staff, { phone: "0300 9998887", hours: "Daily 10–8" });
    const entry = (await t.ctx.db.find("audit", { where: { action: "settings.update" } }))[0];
    expect((entry.meta as { changed: string[] }).changed.sort()).toEqual(["hours", "phone"]);
    expect(JSON.stringify(entry)).not.toContain("9998887");
  });

  it("does nothing, and writes nothing, when nothing changed", async () => {
    const before = await t.ctx.db.count("audit");
    const current = await loadSettings(t.ctx.db);
    expect((await updateSettings(t.ctx, staff, { name: current.name })).ok).toBe(true);
    expect(await t.ctx.db.count("audit")).toBe(before);
  });

  it("will not leave the shop unable to sell", async () => {
    expect(await updateSettings(t.ctx, staff, { delivery: DEFAULT_SETTINGS.delivery.map((d) => ({ ...d, enabled: false })) })).toMatchObject({ ok: false, field: "delivery" });
    expect(await updateSettings(t.ctx, staff, { payment: DEFAULT_SETTINGS.payment.map((p) => ({ ...p, enabled: false })) })).toMatchObject({ ok: false, field: "payment" });
    expect(await updateSettings(t.ctx, staff, { payment: [] })).toMatchObject({ ok: false, field: "payment" });
    expect(await updateSettings(t.ctx, staff, { payment: [...DEFAULT_SETTINGS.payment, { id: "bank-transfer" as never, label: "Bank transfer", blurb: "", detail: "", enabled: true }] })).toMatchObject({ ok: false, field: "payment" });
    expect((await loadSettings(t.ctx.db)).delivery.every((d) => d.enabled)).toBe(true);
  });

  it("checks contact, money, links and product choices", async () => {
    const bad = async (patch: Parameters<typeof updateSettings>[2]) => (await updateSettings(t.ctx, staff, patch)) as { ok: boolean; field?: string };
    expect(await bad({ email: "not-an-email" })).toMatchObject({ ok: false, field: "email" });
    expect(await bad({ whatsappNumber: "+92 300 1234567" })).toMatchObject({ ok: false, field: "whatsappNumber" });
    expect(await bad({ freeShippingThreshold: -5 })).toMatchObject({ ok: false, field: "freeShippingThreshold" });
    expect(await bad({ returnWindowDays: 400 })).toMatchObject({ ok: false, field: "returnWindowDays" });
    expect(await bad({ socials: { instagram: "javascript:alert(1)", tiktok: "", youtube: "" } })).toMatchObject({ ok: false, field: "socials" });
    expect(await bad({ socials: { instagram: "http://insecure.example", tiktok: "", youtube: "" } })).toMatchObject({ ok: false, field: "socials" });
    expect(await bad({ announcement: { enabled: true, text: "", href: "" } })).toMatchObject({ ok: false, field: "announcement" });
    expect(await bad({ announcement: { enabled: true, text: "Sale", href: "//evil.example" } })).toMatchObject({ ok: false, field: "announcement" });
    expect(await bad({ heroProductId: "ghost" })).toMatchObject({ ok: false, field: "heroProductId" });
    expect(await bad({ homeFeaturedIds: ["red-flag", "ghost"] })).toMatchObject({ ok: false, field: "homeFeaturedIds" });
    expect(await bad({ principles: [{ title: "", text: "x" }] })).toMatchObject({ ok: false, field: "principles" });
    expect(await bad({ ordersClosedMessage: "x".repeat(300) })).toMatchObject({ ok: false, field: "ordersClosedMessage" });
    await t.ctx.db.update("products", "red-flag", { status: "draft" });
    expect(await bad({ heroProductId: "red-flag" })).toMatchObject({ ok: false, field: "heroProductId" });
  });

  it("closes the shop to new orders when asked", async () => {
    await updateSettings(t.ctx, staff, { ordersOpen: false, ordersClosedMessage: "Back on Monday." });
    const r = await placeOrder(t.ctx, { lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }], email: "a@b.co", shipping: { ...EMPTY_ADDRESS, fullName: "A B", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true }, { customerId: null, ip: null });
    expect(r).toMatchObject({ ok: false });
  });

  it("applies the same checks to defaults, so a fresh database is always valid", async () => {
    const products = await t.ctx.db.find("products");
    expect(problemWithSettings(await loadSettings(t.ctx.db), products)).toBeNull();
  });

  it("tells the owner what is still to do before launch", async () => {
    let list = await setupChecklist(t.ctx.db);
    expect(list.find((i) => i.id === "email")!.done).toBe(false);
    expect(list.find((i) => i.id === "products")!.done).toBe(true);
    expect(list.map((i) => i.id)).toEqual(["email", "whatsapp", "delivery", "products", "team"]); // no bank details to replace any more
    await updateSettings(t.ctx, staff, { email: "orders@mybaddie.pk", whatsappNumber: "923001234567" });
    list = await setupChecklist(t.ctx.db);
    expect(list.filter((i) => ["email", "whatsapp"].includes(i.id)).every((i) => i.done)).toBe(true);
  });
});

describe("customers", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  async function shopper(email: string, name = "Sana Malik") {
    const r = await registerCustomer(t.ctx, { name, email, phone: "", password: STRONG, newsletter: false, ip: "9.9.9.9" });
    if (!r.ok) throw new Error(r.error);
    t.mailer.sent.length = 0;
    return r;
  }
  const buy = (email: string, customerId: string | null) => placeOrder(t.ctx, { lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }], email, shipping: { ...EMPTY_ADDRESS, fullName: "S M", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true }, { customerId, ip: null });

  it("lists accounts with what they have spent (cancelled orders do not count), and filters", async () => {
    const a = await shopper("sana@example.com");
    await shopper("omar@example.com", "Omar Farooq");
    const o1 = await buy("sana@example.com", a.customer.id);
    await buy("sana@example.com", null); // a guest order with the same email counts too
    if (!o1.ok) throw new Error("order");
    await setOrderStatus(t.ctx, staff, o1.order.id, { status: "confirmed" });
    const all = await listCustomers(t.ctx.db);
    expect(all.total).toBe(2);
    const sana = all.rows.find((r) => r.customer.email === "sana@example.com")!;
    expect(sana.orders).toBe(2);
    expect(sana.spent).toBe(o1.order.total * 2);
    expect(all.rows.find((r) => r.customer.email === "omar@example.com")).toMatchObject({ orders: 0, spent: 0, lastOrderAt: null });
    expect((await listCustomers(t.ctx.db, { q: "farooq" })).rows.map((r) => r.customer.email)).toEqual(["omar@example.com"]);
    expect((await listCustomers(t.ctx.db, { filter: "unverified" })).total).toBe(2);
    expect((await listCustomers(t.ctx.db, { filter: "disabled" })).total).toBe(0);
  });

  it("switches an account off, ends its sessions, and switches it on again", async () => {
    const a = await shopper("sana@example.com");
    const s = await createSession(t.ctx, { kind: "customer", subjectId: a.customer.id });
    expect(s.token).toBeTruthy();
    expect(await t.ctx.db.count("sessions", { subjectId: a.customer.id })).toBeGreaterThan(0);
    expect((await setCustomerDisabled(t.ctx, staff, a.customer.id, true)).ok).toBe(true);
    expect((await t.ctx.db.get("customers", a.customer.id))!.disabled).toBe(true);
    expect(await t.ctx.db.count("sessions", { subjectId: a.customer.id })).toBe(0);
    expect(await sendCustomerResetLink(t.ctx, staff, a.customer.id)).toMatchObject({ ok: false });
    await setCustomerDisabled(t.ctx, staff, a.customer.id, false);
    expect((await t.ctx.db.get("customers", a.customer.id))!.disabled).toBe(false);
    expect(await setCustomerDisabled(t.ctx, staff, "missing", true)).toMatchObject({ ok: false });
    expect((await t.ctx.db.find("audit", { where: { entity: "customer" } })).map((e) => e.action).filter((a) => a !== "customer.register").sort()).toEqual(["customer.disable", "customer.enable"]);
  });

  it("signs a customer out everywhere, sends reset and verification links", async () => {
    const a = await shopper("sana@example.com");
    await createSession(t.ctx, { kind: "customer", subjectId: a.customer.id });
    await createSession(t.ctx, { kind: "customer", subjectId: a.customer.id });
    const out = await signOutCustomerEverywhere(t.ctx, staff, a.customer.id);
    expect(out.ok && out.ended).toBeGreaterThanOrEqual(2);
    expect((await sendCustomerResetLink(t.ctx, staff, a.customer.id)).ok).toBe(true);
    expect(t.mailer.sent.map((m) => m.kind)).toEqual(["customer-password-reset"]);
    t.mailer.sent.length = 0;
    t.clock.advance(5 * 60_000);
    expect((await sendCustomerVerification(t.ctx, staff, a.customer.id)).ok).toBe(true);
    expect(t.mailer.sent.map((m) => m.kind)).toEqual(["email-verify"]);
  });
});

describe("messages and the newsletter", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const send = (message: string, email = "sara@example.com") => submitContact(t.ctx, { name: "Sara Ali", email, phone: "", topic: "order", order: "", message }, "3.3.3.3");

  it("lists, searches and counts messages, and moves them through the statuses", async () => {
    await send("Where is my parcel? It has been a week.");
    t.clock.advance(60_000);
    await send("Do you ship to Dubai?", "omar@example.com");
    const all = await listMessages(t.ctx.db);
    expect(all.rows.map((m) => m.email)).toEqual(["omar@example.com", "sara@example.com"]);
    expect(all.counts).toMatchObject({ all: 2, new: 2 });
    expect((await listMessages(t.ctx.db, { q: "dubai" })).rows).toHaveLength(1);
    const id = all.rows[1].id;
    expect((await updateMessage(t.ctx, staff, id, { status: "replied", note: "Called her, parcel is at the depot." })).ok).toBe(true);
    expect((await listMessages(t.ctx.db, { status: "new" })).total).toBe(1);
    expect((await listMessages(t.ctx.db)).counts).toMatchObject({ new: 1, replied: 1 });
    expect(await updateMessage(t.ctx, staff, id, { status: "spam" as never })).toMatchObject({ ok: false });
    expect((await deleteMessage(t.ctx, staff, id)).ok).toBe(true);
    expect(await deleteMessage(t.ctx, staff, id)).toMatchObject({ ok: false });
  });

  it("manages subscribers, and exports a CSV that cannot run as a formula", async () => {
    await subscribeToNewsletter(t.ctx, { email: "a@example.com" }, "4.4.4.4");
    t.clock.advance(1000);
    await subscribeToNewsletter(t.ctx, { email: "b@example.com" }, "4.4.4.5");
    expect((await addSubscriber(t.ctx, staff, " C@Example.com ")).ok).toBe(true);
    expect(await addSubscriber(t.ctx, staff, "c@example.com")).toMatchObject({ ok: false, field: "email" });
    expect(await addSubscriber(t.ctx, staff, "nope")).toMatchObject({ ok: false, field: "email" });
    await t.ctx.db.insert("subscribers", { id: "sub_evil", email: "=cmd|' /C calc'!A0@example.com", subscribedAt: t.clock.now.toISOString(), source: "site", unsubscribedAt: null });
    const sub = (await t.ctx.db.findOne("subscribers", { email: "b@example.com" }))!;
    await t.ctx.db.update("subscribers", sub.id, { unsubscribedAt: t.clock.now.toISOString() });
    const list = await listSubscribers(t.ctx.db);
    expect(list).toMatchObject({ total: 4, active: 3, all: 4 });
    const csv = await subscribersCsv(t.ctx.db);
    expect(csv.split("\r\n")[0]).toBe("email,subscribed_at,source");
    expect(csv).toContain("a@example.com");
    expect(csv).toContain("c@example.com");
    expect(csv).not.toContain("b@example.com"); // unsubscribed
    expect(csv).toContain("'=cmd"); // defused
    expect((await removeSubscriber(t.ctx, staff, sub.id)).ok).toBe(true);
    expect(await removeSubscriber(t.ctx, staff, sub.id)).toMatchObject({ ok: false });
  });
});

describe("uploads", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("stores a real picture under a random name and records it", async () => {
    const r = await saveUpload(t.ctx, staff, { filename: "red flag.png", bytes: png(900, 1200), alt: "Red Flag roll-on" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.media).toMatchObject({ mime: "image/png", width: 900, height: 1200, filename: "red flag.png", alt: "Red Flag roll-on", createdBy: staff.label });
    expect(r.media.key).toMatch(/^2026\/12\/[0-9a-f]{18}\.png$/);
    expect(r.media.url).toBe(`/media/${r.media.key}`);
    expect(await t.ctx.storage.get(r.media.key)).not.toBeNull();
    expect((await listMedia(t.ctx.db)).total).toBe(1);
  });

  it("looks at the file itself: a script with a .png name is refused, and so are tiny, huge and oversized files", async () => {
    expect(await saveUpload(t.ctx, staff, { filename: "evil.png", bytes: Buffer.from("<svg onload=alert(1)></svg>") })).toMatchObject({ ok: false });
    expect(await saveUpload(t.ctx, staff, { filename: "x.png", bytes: Buffer.alloc(0) })).toMatchObject({ ok: false });
    expect(await saveUpload(t.ctx, staff, { filename: "tiny.png", bytes: png(10, 10) })).toMatchObject({ ok: false });
    expect(await saveUpload(t.ctx, staff, { filename: "huge.png", bytes: png(9000, 9000) })).toMatchObject({ ok: false });
    expect(await saveUpload(t.ctx, staff, { filename: "big.png", bytes: Buffer.concat([png(500, 500), Buffer.alloc(MAX_UPLOAD_BYTES)]) })).toMatchObject({ ok: false });
    expect((await listMedia(t.ctx.db)).total).toBe(0);
  });

  it("cleans up names and will not delete a picture a product uses", async () => {
    const r = await saveUpload(t.ctx, staff, { filename: "../../etc/<passwd>.png", bytes: png(300, 300) });
    if (!r.ok) throw new Error(r.error);
    expect(r.media.filename).not.toMatch(/[<>/\\]/);
    await t.ctx.db.update("products", "red-flag", { image: { src: r.media.url, alt: "x", w: 300, h: 300 } });
    expect(await deleteMedia(t.ctx, staff, r.media.id)).toMatchObject({ ok: false });
    await t.ctx.db.update("products", "red-flag", { image: null });
    expect((await deleteMedia(t.ctx, staff, r.media.id)).ok).toBe(true);
    expect(await t.ctx.storage.get(r.media.key)).toBeNull();
    expect(await deleteMedia(t.ctx, staff, r.media.id)).toMatchObject({ ok: false });
  });
});

describe("dashboard", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const buy = (qty: number, product = "red-flag", variant: string | undefined = "10ml") =>
    placeOrder(t.ctx, { lines: [{ productId: product, variantId: variant, quantity: qty }], email: "a@b.co", shipping: { ...EMPTY_ADDRESS, fullName: "A B", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true }, { customerId: null, ip: null });

  it("adds up sales by period and day, ignores cancelled orders, and ranks what sold", async () => {
    const old = await buy(1);
    if (!old.ok) throw new Error("order");
    t.clock.advance(10 * DAY);
    const a = await buy(2);
    t.clock.advance(1000);
    const b = await buy(1, "black-flag");
    t.clock.advance(1000);
    if (!a.ok || !b.ok) throw new Error("order");
    const c = await buy(1);
    if (!c.ok) throw new Error("order");
    const { cancelOrderByShop } = await import("@/server/services/admin/orders");
    await cancelOrderByShop(t.ctx, staff, c.order.id, {});
    const d = await loadDashboard(t.ctx.db, t.clock.now);
    expect(d.today.orders).toBe(2);
    expect(d.today.revenue).toBe(a.order.total + b.order.total);
    expect(d.week.orders).toBe(2);
    expect(d.month.orders).toBe(3); // the one from ten days ago still counts for the month
    expect(d.daily).toHaveLength(14);
    expect(d.daily.at(-1)).toMatchObject({ orders: 2, revenue: a.order.total + b.order.total });
    expect(d.daily.at(-11)).toMatchObject({ orders: 1 });
    expect(d.top[0]).toMatchObject({ productId: "red-flag", units: 3 });
    expect(d.toProcess).toBe(3); // everything not cancelled is still pending
    expect(d.recent[0].id).toBe(c.order.id);
  });

  it("flags low and empty shelves and counts what needs attention", async () => {
    await t.ctx.db.update("products", "red-flag", { variants: (await t.ctx.db.get("products", "red-flag"))!.variants.map((v) => (v.id === "10ml" ? { ...v, stock: 0 } : v)) });
    await submitContact(t.ctx, { name: "Sara", email: "s@example.com", phone: "", topic: "order", order: "", message: "Hello there, a question." }, "1.1.1.1");
    await subscribeToNewsletter(t.ctx, { email: "n@example.com" }, "2.2.2.2");
    const d = await loadDashboard(t.ctx.db, t.clock.now);
    expect(d.lowStock[0]).toMatchObject({ productId: "red-flag", size: "10 ml", stock: 0 });
    expect(d.outOfStock).toBeGreaterThanOrEqual(1);
    expect(d.newMessages).toBe(1);
    expect(d.subscribers).toBe(1);
    expect(d.setup.length).toBeGreaterThan(3);
  });
});
