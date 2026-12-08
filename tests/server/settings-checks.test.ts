import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/store-settings";
import { problemWithSettings } from "@/server/services/admin/settings";

/** Every product the defaults mention exists and is on sale, so only the change under test can be wrong. */
const products = [...new Set([DEFAULT_SETTINGS.heroProductId, ...DEFAULT_SETTINGS.homeFeaturedIds])].map((id) => ({ id, status: "active" }));

const settings = (change: (s: StoreSettings) => void): StoreSettings => {
  const s = structuredClone(DEFAULT_SETTINGS);
  change(s);
  return s;
};
const standard = (s: StoreSettings) => s.delivery.find((d) => d.id === "standard")!;
const express = (s: StoreSettings) => s.delivery.find((d) => d.id === "express")!;
const bankTransfer = (s: StoreSettings) => s.payment.find((p) => p.id === "bank-transfer")!;
const cod = (s: StoreSettings) => s.payment.find((p) => p.id === "cod")!;

const REFUSED: [string, (s: StoreSettings) => void, string | undefined][] = [
  ["an empty shop name", (s) => (s.name = "  "), "name"],
  ["a shop name over 40 characters", (s) => (s.name = "x".repeat(41)), "name"],
  ["a tagline over 60 characters", (s) => (s.tagline = "x".repeat(61)), "tagline"],
  ["a descriptor over 40 characters", (s) => (s.descriptor = "x".repeat(41)), "descriptor"],
  ["a description over 400 characters", (s) => (s.description = "x".repeat(401)), "description"],
  ["seven principles", (s) => (s.principles = Array.from({ length: 7 }, () => ({ title: "Rule", text: "Text." }))), "principles"],
  ["a principle without a heading", (s) => (s.principles[0].title = " "), "principles"],
  ["a principle with an over-long heading", (s) => (s.principles[0].title = "x".repeat(81)), "principles"],
  ["a principle with an over-long sentence", (s) => (s.principles[0].text = "x".repeat(301)), "principles"],
  ["an email that is not one", (s) => (s.email = "not-an-email"), "email"],
  ["a phone number over 30 characters", (s) => (s.phone = "0".repeat(31)), "phone"],
  ["a WhatsApp number with a plus sign", (s) => (s.whatsappNumber = "+923001234567"), "whatsappNumber"],
  ["a WhatsApp number that is too short", (s) => (s.whatsappNumber = "1234567"), "whatsappNumber"],
  ["a WhatsApp number with letters", (s) => (s.whatsappNumber = "92300abc4567"), "whatsappNumber"],
  ["an address over 200 characters", (s) => (s.address = "x".repeat(201)), "address"],
  ["opening hours over 80 characters", (s) => (s.hours = "x".repeat(81)), "address"],
  ["a negative free-delivery threshold", (s) => (s.freeShippingThreshold = -1), "freeShippingThreshold"],
  ["a free-delivery threshold with paisas", (s) => (s.freeShippingThreshold = 6000.5), "freeShippingThreshold"],
  ["an absurd free-delivery threshold", (s) => (s.freeShippingThreshold = 10_000_001), "freeShippingThreshold"],
  ["a return window of 91 days", (s) => (s.returnWindowDays = 91), "returnWindowDays"],
  ["a negative return window", (s) => (s.returnWindowDays = -1), "returnWindowDays"],
  ["a fractional return window", (s) => (s.returnWindowDays = 7.5), "returnWindowDays"],
  ["a low-stock warning of 1001", (s) => (s.lowStockThreshold = 1001), "lowStockThreshold"],
  ["a negative low-stock warning", (s) => (s.lowStockThreshold = -1), "lowStockThreshold"],
  ["a missing express option", (s) => (s.delivery = s.delivery.filter((d) => d.id !== "express")), "delivery"],
  ["two standard options", (s) => (s.delivery = [standard(s), { ...standard(s) }]), "delivery"],
  ["a delivery option without a name", (s) => (standard(s).label = " "), "delivery"],
  ["a delivery timing over 40 characters", (s) => (express(s).eta = "x".repeat(41)), "delivery"],
  ["a delivery note over 80 characters", (s) => (standard(s).note = "x".repeat(81)), "delivery"],
  ["a negative delivery fee", (s) => (standard(s).fee = -1), "delivery"],
  ["a fractional delivery fee", (s) => (express(s).fee = 499.5), "delivery"],
  ["a delivery fee over 100,000", (s) => (express(s).fee = 100_001), "delivery"],
  ["every delivery option switched off", (s) => s.delivery.forEach((d) => (d.enabled = false)), "delivery"],
  ["more than 60 express cities", (s) => (s.expressCities = Array.from({ length: 61 }, (_, i) => `City ${i}`)), "expressCities"],
  ["an empty express city", (s) => (s.expressCities = ["Karachi", " "]), "expressCities"],
  ["an express city name over 40 characters", (s) => (s.expressCities = ["x".repeat(41)]), "expressCities"],
  ["a missing payment method", (s) => (s.payment = s.payment.filter((p) => p.id !== "cod")), "payment"],
  ["a payment method without a name", (s) => (cod(s).label = ""), "payment"],
  ["a payment blurb over 140 characters", (s) => (cod(s).blurb = "x".repeat(141)), "payment"],
  ["a payment detail over 300 characters", (s) => (cod(s).detail = "x".repeat(301)), "payment"],
  ["every way to pay switched off", (s) => s.payment.forEach((p) => (p.enabled = false)), "payment"],
  ["bank transfer on without a bank name", (s) => (s.bank.bankName = " "), "bank"],
  ["bank transfer on without an account title", (s) => (s.bank.accountTitle = ""), "bank"],
  ["bank transfer on with a very short account number", (s) => (s.bank.accountNumber = "123"), "bank"],
  ["a bank detail over 60 characters", (s) => (s.bank.iban = "x".repeat(61)), "bank"],
  ["an announcement switched on without text", (s) => (s.announcement = { enabled: true, text: "  ", href: "" }), "announcement"],
  ["an announcement over 140 characters", (s) => (s.announcement = { enabled: true, text: "x".repeat(141), href: "" }), "announcement"],
  ["an announcement link that runs a script", (s) => (s.announcement = { enabled: true, text: "Sale", href: "javascript:alert(1)" }), "announcement"],
  ["an announcement link to another site by a bare //", (s) => (s.announcement = { enabled: true, text: "Sale", href: "//evil.test" }), "announcement"],
  ["an announcement link hiding another site behind a tab", (s) => (s.announcement = { enabled: true, text: "Sale", href: "/\t/evil.test" }), "announcement"],
  ["an announcement link with plain http", (s) => (s.announcement = { enabled: true, text: "Sale", href: "http://x.test" }), "announcement"],
  ["a closed-shop message over 200 characters", (s) => (s.ordersClosedMessage = "x".repeat(201)), "ordersClosedMessage"],
  ["a social link with plain http", (s) => (s.socials.instagram = "http://instagram.com/baddie"), "socials"],
  ["a social link without a scheme", (s) => (s.socials.tiktok = "tiktok.com/@baddie"), "socials"],
  ["a social link that runs a script", (s) => (s.socials.youtube = "javascript:alert(1)"), "socials"],
  ["a social link over 200 characters", (s) => (s.socials.instagram = `https://x.test/${"a".repeat(200)}`), "socials"],
  ["a hero that does not exist", (s) => (s.heroProductId = "nothing"), "heroProductId"],
  ["more than 12 home favourites", (s) => (s.homeFeaturedIds = Array.from({ length: 13 }, () => "red-flag")), "homeFeaturedIds"],
  ["a home favourite that no longer exists", (s) => (s.homeFeaturedIds = ["red-flag", "gone"]), "homeFeaturedIds"],
  ["a placeholder the site does not know", (s) => (s.announcement = { enabled: true, text: "Free over {{freeShippingThrehold}}", href: "" }), undefined],
  ["a placeholder the site does not know in a delivery note", (s) => (standard(s).note = "Fee {{nope}}"), undefined],
];

describe("what the finished settings must satisfy", () => {
  it("passes the defaults a new shop starts with", () => {
    expect(problemWithSettings(structuredClone(DEFAULT_SETTINGS), products)).toBeNull();
  });

  it.each(REFUSED)("refuses %s", (_what, change, field) => {
    const problem = problemWithSettings(settings(change), products);
    expect(problem).not.toBeNull();
    expect(problem?.field).toBe(field);
    expect(problem?.error.length).toBeGreaterThan(10);
  });

  it("names the placeholder it does not know", () => {
    const problem = problemWithSettings(settings((s) => (s.announcement = { enabled: true, text: "Free over {{freeShippingThrehold}}", href: "" })), products);
    expect(problem?.error).toContain("freeShippingThrehold");
  });

  it("accepts the edges: the longest allowed values, and everything optional left empty", () => {
    const edges = settings((s) => {
      s.name = "x".repeat(40);
      s.tagline = "x".repeat(60);
      s.descriptor = "x".repeat(40);
      s.description = "x".repeat(400);
      s.principles = Array.from({ length: 6 }, () => ({ title: "x".repeat(80), text: "x".repeat(300) }));
      s.phone = "0".repeat(30);
      s.whatsappNumber = "923001234567";
      s.address = "x".repeat(200);
      s.hours = "x".repeat(80);
      s.freeShippingThreshold = 0;
      s.returnWindowDays = 90;
      s.lowStockThreshold = 1000;
      standard(s).fee = 0;
      express(s).fee = 100_000;
      s.expressCities = [];
      s.ordersClosedMessage = "x".repeat(200);
      s.announcement = { enabled: true, text: "x".repeat(140), href: "https://example.com/sale" };
      s.socials = { instagram: "https://instagram.com/baddie", tiktok: "", youtube: "" };
      s.homeFeaturedIds = [];
    });
    expect(problemWithSettings(edges, products)).toBeNull();
  });

  it("accepts the ways an announcement can link", () => {
    for (const href of ["", "/shop?list=new", "/collections/limited", "https://example.com/sale"]) {
      expect(problemWithSettings(settings((s) => (s.announcement = { enabled: true, text: "Sale", href })), products), href).toBeNull();
    }
  });

  it("does not ask for bank details while bank transfer is switched off", () => {
    const noBank = settings((s) => {
      bankTransfer(s).enabled = false;
      s.bank = { bankName: "", accountTitle: "", accountNumber: "", iban: "" };
    });
    expect(problemWithSettings(noBank, products)).toBeNull();
  });

  it("lets a single delivery option or a single way to pay stay on", () => {
    expect(problemWithSettings(settings((s) => (express(s).enabled = false)), products)).toBeNull();
    expect(problemWithSettings(settings((s) => (standard(s).enabled = false)), products)).toBeNull();
    expect(problemWithSettings(settings((s) => (cod(s).enabled = false)), products)).toBeNull();
  });

  it("wants a hero that is on sale, not one that is only a draft or archived", () => {
    for (const status of ["draft", "archived"]) {
      const shelf = products.map((p) => (p.id === DEFAULT_SETTINGS.heroProductId ? { ...p, status } : p));
      expect(problemWithSettings(structuredClone(DEFAULT_SETTINGS), shelf)?.field, status).toBe("heroProductId");
    }
  });
});
