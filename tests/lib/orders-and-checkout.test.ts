import { describe, expect, it } from "vitest";
import { EMPTY_ADDRESS, LIMITS_TEXT, validateAddress, validateCheckout, type AddressForm, type CheckoutPayload } from "@/lib/commerce/checkout";
import {
  ALL_STATUSES,
  FIRST_ORDER_NUMBER,
  ORDER_STATUSES,
  formatOrderNumber,
  initialPaymentStatus,
  isCancellable,
  nextStatus,
  normalizeOrderNumber,
  orderMatchesContact,
  statusLabel,
  type Order,
  type OrderStatus,
} from "@/lib/commerce/orders";

/* The rules the checkout form and the server share, and the small rules about an order's number and journey. They are pure,
   so each one is tried here directly, with the awkward inputs a real person (or a script) would type. */

const address: AddressForm = { fullName: "Hira Khan", phone: "0300 1234567", line1: "House 12, Street 4", line2: "", city: "Lahore", province: "Punjab", postalCode: "54000" };

const payload = (over: Partial<CheckoutPayload> = {}): CheckoutPayload => ({
  lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }],
  email: "hira@example.com",
  shipping: address,
  billingSameAsShipping: true,
  billing: EMPTY_ADDRESS,
  paymentMethod: "cod",
  delivery: "standard",
  giftWrap: false,
  giftNote: "",
  notes: "",
  newsletter: false,
  acceptedTerms: true,
  ...over,
});

describe("validateAddress", () => {
  const problems = (over: Partial<AddressForm>, prefix = "ship") => Object.keys(validateAddress({ ...address, ...over }, prefix)).sort();

  it("accepts a complete address, with or without the optional parts", () => {
    expect(validateAddress(address, "ship")).toEqual({});
    expect(validateAddress({ ...address, postalCode: "", line2: "" }, "ship")).toEqual({});
  });

  it("asks for each required part on its own, and names the field in the error key", () => {
    expect(problems({ fullName: "" })).toEqual(["ship.fullName"]);
    expect(problems({ phone: "" })).toEqual(["ship.phone"]);
    expect(problems({ line1: "" })).toEqual(["ship.line1"]);
    expect(problems({ city: "" })).toEqual(["ship.city"]);
    expect(problems({ province: "" })).toEqual(["ship.province"]);
    expect(problems({ city: "" }, "bill")).toEqual(["bill.city"]);
  });

  it("reports everything that is missing at once", () => {
    expect(Object.keys(validateAddress(EMPTY_ADDRESS, "ship")).sort()).toEqual(["ship.city", "ship.fullName", "ship.line1", "ship.phone", "ship.province"]);
  });

  it("counts letters, not spaces: a name or street made of blanks is empty", () => {
    expect(problems({ fullName: "A" })).toEqual(["ship.fullName"]);
    expect(problems({ fullName: "   " })).toEqual(["ship.fullName"]);
    expect(problems({ fullName: "Al" })).toEqual([]);
    expect(problems({ line1: "H 1" })).toEqual(["ship.line1"]);
    expect(problems({ line1: "     1   " })).toEqual(["ship.line1"]);
    expect(problems({ line1: "H 1 2" })).toEqual([]);
    expect(problems({ city: " L " })).toEqual(["ship.city"]);
    expect(problems({ city: "Ok" })).toEqual([]);
  });

  it("takes the usual ways of writing a Pakistani phone number and refuses what is not one", () => {
    for (const phone of ["0300 1234567", "03001234567", "0300-1234567", "+92 300 1234567", "+923001234567", "0092 300 1234567", "923001234567", "042 12345678", "051-2345678"]) {
      expect(problems({ phone }), phone).toEqual([]);
    }
    for (const phone of ["12345", "abc", "0300 12345", "03001234567890", "0300 123 456 78 90", "+1 202 555 0100", "300 1234567"]) {
      expect(problems({ phone }), phone).toEqual(["ship.phone"]);
    }
  });

  it("treats the postal code as optional, but not as free text", () => {
    for (const postalCode of ["", "54000", "5400", "540000", " 54000 "]) expect(problems({ postalCode }), postalCode).toEqual([]);
    for (const postalCode of ["540", "54 000", "5400A", "1234567", "abcde", "54000-1"]) expect(problems({ postalCode }), postalCode).toEqual(["ship.postalCode"]);
  });
});

describe("validateCheckout", () => {
  it("accepts a complete order", () => {
    expect(validateCheckout(payload())).toEqual({});
  });

  it("needs an email address that looks like one", () => {
    for (const email of ["", "   ", "nope", "a@b", "a b@c.de", "@c.de", "a@.de", "a@b.c"]) expect(validateCheckout(payload({ email })), email).toHaveProperty("email");
    for (const email of ["a@b.co", " hira@example.com ", "first.last+tag@mail.example.pk"]) expect(validateCheckout(payload({ email })), email).not.toHaveProperty("email");
  });

  it("needs the terms to be accepted", () => {
    expect(validateCheckout(payload({ acceptedTerms: false }))).toHaveProperty("terms");
  });

  it("checks the billing address only when it differs from the shipping address", () => {
    expect(validateCheckout(payload({ billingSameAsShipping: true, billing: EMPTY_ADDRESS }))).toEqual({});
    const errors = validateCheckout(payload({ billingSameAsShipping: false, billing: EMPTY_ADDRESS }));
    expect(Object.keys(errors).sort()).toEqual(["bill.city", "bill.fullName", "bill.line1", "bill.phone", "bill.province"]);
    expect(validateCheckout(payload({ billingSameAsShipping: false, billing: address }))).toEqual({});
  });

  it("checks the shipping address under its own keys", () => {
    const errors = validateCheckout(payload({ shipping: { ...address, city: "", phone: "1" } }));
    expect(Object.keys(errors).sort()).toEqual(["ship.city", "ship.phone"]);
  });

  it("limits the delivery note and the gift note, to the character", () => {
    expect(validateCheckout(payload({ notes: "x".repeat(LIMITS_TEXT.notes) }))).toEqual({});
    expect(validateCheckout(payload({ notes: "x".repeat(LIMITS_TEXT.notes + 1) }))).toHaveProperty("notes");
    expect(validateCheckout(payload({ giftNote: "x".repeat(LIMITS_TEXT.giftNote) }))).toEqual({});
    expect(validateCheckout(payload({ giftNote: "x".repeat(LIMITS_TEXT.giftNote + 1) }))).toHaveProperty("giftNote");
  });

  it("reports every problem together instead of one at a time", () => {
    const errors = validateCheckout(payload({ email: "x", acceptedTerms: false, notes: "x".repeat(600), shipping: { ...address, province: "" } }));
    expect(Object.keys(errors).sort()).toEqual(["email", "notes", "ship.province", "terms"]);
  });
});

describe("order numbers", () => {
  it("are written BD-<number>, starting from 10240", () => {
    expect(FIRST_ORDER_NUMBER).toBe(10240);
    expect(formatOrderNumber(10240)).toBe("BD-10240");
    expect(formatOrderNumber(123456)).toBe("BD-123456");
  });

  it("are recognised however a person types them", () => {
    for (const typed of ["BD-10241", "bd-10241", "bd 10241", "BD10241", "#10241", "10241", "  BD-10241  ", "BD-010241", "Order BD-10241", "BD‑10241" /* a non-breaking hyphen */, "BD-1 0 2 4 1"]) {
      expect(normalizeOrderNumber(typed), typed).toBe("BD-10241");
    }
  });

  it("are refused when there are too few digits to be one", () => {
    for (const typed of ["", "   ", "BD-", "abc", "BD-102", "#12", "1-2-3"]) expect(normalizeOrderNumber(typed), typed).toBeNull();
    expect(normalizeOrderNumber("BD-1024")).toBe("BD-1024");
  });

  it("keep only digits, so nothing else typed in the box can reach a lookup", () => {
    expect(normalizeOrderNumber("BD-10241'; DROP TABLE orders;--")).toBe("BD-10241");
    expect(normalizeOrderNumber("../../etc/passwd 10241")).toBe("BD-10241");
  });
});

describe("an order's journey", () => {
  it("goes placed, confirmed, boxed, shipped, out for delivery, delivered, and then ends", () => {
    const visited: string[] = [];
    for (let s: OrderStatus | null = ORDER_STATUSES[0].id; s; s = nextStatus(s)) visited.push(s);
    expect(visited).toEqual(["pending", "confirmed", "packed", "shipped", "out-for-delivery", "delivered"]);
    expect(visited).toEqual(ORDER_STATUSES.map((s) => s.id));
    expect(nextStatus("delivered")).toBeNull();
  });

  it("does not continue from a cancelled order or from a status it does not know", () => {
    expect(nextStatus("cancelled")).toBeNull();
    expect(nextStatus("lost-in-space" as OrderStatus)).toBeNull();
    expect(ALL_STATUSES).toEqual([...ORDER_STATUSES.map((s) => s.id), "cancelled"]);
  });

  it("lets a customer cancel only until the order is boxed", () => {
    const answers = Object.fromEntries(ALL_STATUSES.map((status) => [status, isCancellable({ status })]));
    expect(answers).toEqual({ pending: true, confirmed: true, packed: false, shipped: false, "out-for-delivery": false, delivered: false, cancelled: false });
  });

  it("names each status in plain words", () => {
    expect(statusLabel("packed")).toBe("Boxed");
    expect(statusLabel("out-for-delivery")).toBe("Out for delivery");
    expect(statusLabel("cancelled")).toBe("Cancelled");
  });

  it("starts every new order unpaid, because the courier collects the money", () => {
    expect(initialPaymentStatus("cod")).toBe("unpaid");
  });
});

describe("who may look at an order", () => {
  const order = { customer: { email: "Hira@Example.com ", phone: "0300 1234567" }, shipping: { phone: "+92 311 7654321" } } as unknown as Pick<Order, "customer" | "shipping">;

  it("accepts the email on the order, in any case and with stray spaces", () => {
    for (const contact of ["hira@example.com", "HIRA@EXAMPLE.COM", "  Hira@Example.com  "]) expect(orderMatchesContact(order, contact), contact).toBe(true);
  });

  it("accepts the customer's phone or the delivery phone, however it is written", () => {
    for (const contact of ["0300 1234567", "03001234567", "0300-1234567", "+92 300 1234567", "923001234567", "0311 7654321", "+923117654321"]) {
      expect(orderMatchesContact(order, contact), contact).toBe(true);
    }
  });

  it("refuses an empty entry, another email, another phone, a partial phone and an email that merely contains the right one", () => {
    for (const contact of ["", "   ", "someone@example.com", "hira@example.org", "0300 7654321", "0300 123456", "300", "12345", "xhira@example.com", "hira@example.com.evil.test", "hira@example.com, other@example.com"]) {
      expect(orderMatchesContact(order, contact), contact).toBe(false);
    }
  });

  it("will not match on a number too short to be a real one, even when the order holds the same short number, or on a blank phone", () => {
    const short = { customer: { email: "a@b.co", phone: "12345" }, shipping: { phone: "12345" } } as unknown as typeof order;
    expect(orderMatchesContact(short, "12345")).toBe(false);
    const blank = { customer: { email: "a@b.co", phone: "" }, shipping: { phone: "" } } as unknown as typeof order;
    expect(orderMatchesContact(blank, "0300 1234567")).toBe(false);
    expect(orderMatchesContact(blank, "a@b.co")).toBe(true);
  });
});
