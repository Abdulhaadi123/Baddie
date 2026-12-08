import type { DeliveryId, PaymentMethodId } from "@/lib/store-settings";
import { isEmail, isPhone } from "@/lib/validation";
import type { LineInput } from "./pricing";

/**
 * What checkout sends and how it is checked. Pure, so the form can show a mistake as soon as it is made and the server
 * can run the very same rules as the check that counts.
 */
export interface AddressForm {
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  postalCode: string;
}

export const EMPTY_ADDRESS: AddressForm = { fullName: "", phone: "", line1: "", line2: "", city: "", province: "", postalCode: "" };
export type FormErrors = Partial<Record<string, string>>;

/** Required fields and shape checks for one address. Errors are keyed `${prefix}.${field}`. */
export function validateAddress(a: AddressForm, prefix: string): FormErrors {
  const e: FormErrors = {};
  if (a.fullName.trim().length < 2) e[`${prefix}.fullName`] = "Enter the recipient's full name.";
  if (!isPhone(a.phone)) e[`${prefix}.phone`] = "Enter a phone number, like 0300 1234567.";
  if (a.line1.trim().length < 5) e[`${prefix}.line1`] = "Enter the house or flat number and the street.";
  if (a.city.trim().length < 2) e[`${prefix}.city`] = "Enter the city.";
  if (!a.province) e[`${prefix}.province`] = "Choose the province.";
  if (a.postalCode && !/^\d{4,6}$/.test(a.postalCode.trim())) e[`${prefix}.postalCode`] = "Use the 5-digit postal code, or leave it empty.";
  return e;
}

export interface CheckoutPayload {
  lines: LineInput[];
  /** the code the shopper applied; the server checks it again */
  couponCode?: string;
  email: string;
  shipping: AddressForm;
  billingSameAsShipping: boolean;
  billing: AddressForm;
  paymentMethod: PaymentMethodId;
  delivery: DeliveryId;
  giftWrap: boolean;
  giftNote: string;
  notes: string;
  newsletter: boolean;
  acceptedTerms: boolean;
}

export const LIMITS_TEXT = { giftNote: 300, notes: 500, line: 200, name: 100 } as const;

export function validateCheckout(p: CheckoutPayload): FormErrors {
  const e: FormErrors = { ...validateAddress(p.shipping, "ship"), ...(p.billingSameAsShipping ? {} : validateAddress(p.billing, "bill")) };
  if (!isEmail(p.email)) e.email = "Enter a valid email address, so we can send your confirmation.";
  if (!p.acceptedTerms) e.terms = "Please accept the terms to place your order.";
  if (p.notes.length > LIMITS_TEXT.notes) e.notes = `Please keep the delivery note under ${LIMITS_TEXT.notes} characters.`;
  if (p.giftNote.length > LIMITS_TEXT.giftNote) e.giftNote = `Please keep the gift note under ${LIMITS_TEXT.giftNote} characters.`;
  return e;
}

/** A product the shop cannot supply in the quantity asked for. */
export interface StockProblem {
  productId: string;
  variantId?: string;
  name: string;
  available: number;
}

/** What placing an order answers the browser: either where to go next, or what to fix. */
export type PlaceOutcome =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string; errors?: FormErrors; stock?: StockProblem[]; couponProblem?: boolean; priceChanged?: { total: number }; retryAfterSec?: number };
