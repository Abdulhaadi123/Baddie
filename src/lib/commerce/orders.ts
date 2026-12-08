import type { DeliveryId, PaymentMethodId } from "@/lib/store-settings";
import { normalizePhone } from "@/lib/validation";

/**
 * Order types and the rules that do not need a database (the status journey, number formats, who may view an order).
 * Orders themselves are created, priced and stored by the server (see server/services/orders.ts); the browser only ever
 * receives the public `Order` shape below.
 */

export const ORDER_STATUSES = [
  { id: "pending", label: "Order placed", description: "We have your order and will confirm it shortly." },
  { id: "confirmed", label: "Confirmed", description: "Your order is confirmed and being prepared." },
  { id: "packed", label: "Boxed", description: "Your fragrance is boxed and waiting for the courier." },
  { id: "shipped", label: "Shipped", description: "Your parcel is on its way." },
  { id: "out-for-delivery", label: "Out for delivery", description: "The courier is on the way to you today." },
  { id: "delivered", label: "Delivered", description: "Your order has been delivered." },
] as const;
export type FlowStatus = (typeof ORDER_STATUSES)[number]["id"];
export type OrderStatus = FlowStatus | "cancelled";
export const ALL_STATUSES: OrderStatus[] = [...ORDER_STATUSES.map((s) => s.id), "cancelled"];

export const PAYMENT_STATUSES = [
  { id: "unpaid", label: "Pay on delivery" },
  { id: "paid", label: "Paid" },
  { id: "refunded", label: "Refunded" },
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]["id"];

export const statusLabel = (s: OrderStatus) => (s === "cancelled" ? "Cancelled" : ORDER_STATUSES.find((x) => x.id === s)?.label ?? s);
/** A status an order saved under an older set of statuses may still carry is shown in plain words rather than as a raw id. */
export const paymentLabel = (s: string) => PAYMENT_STATUSES.find((x) => x.id === s)?.label ?? s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");

export interface Address {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postalCode?: string;
}

export interface SavedAddress extends Address {
  id: string;
  label: string;
  isDefault: boolean;
}

export interface OrderItem {
  productId: string;
  /** the size chosen, so a cancelled order puts the right units back */
  variantId?: string;
  name: string;
  variantLabel?: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderEvent {
  status: OrderStatus;
  at: string;
  note?: string;
  /** the staff member who made the change (the public order never carries this) */
  by?: string;
}

export interface OrderTracking {
  courier: string;
  number: string;
  url: string;
}

export interface Order {
  id: string;
  number: string;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethodId;
  paymentStatus: PaymentStatus;
  customer: { name: string; email: string; phone: string };
  shipping: Address;
  billing: Address;
  billingSameAsShipping: boolean;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  total: number;
  delivery: { id: DeliveryId; label: string; eta: string };
  giftNote?: string;
  giftWrap?: boolean;
  notes?: string;
  tracking?: OrderTracking;
  timeline: OrderEvent[];
}

/** Customers can cancel until the order is boxed. */
export const isCancellable = (o: Pick<Order, "status">) => o.status === "pending" || o.status === "confirmed";

export const FIRST_ORDER_NUMBER = 10240;
export const formatOrderNumber = (n: number) => `BD-${n}`;

/** Cash on delivery is collected by the courier, so every new order starts unpaid. A method paid in advance would start elsewhere. */
export function initialPaymentStatus(method: PaymentMethodId): PaymentStatus {
  void method;
  return "unpaid";
}

/** The next step in the delivery journey, or null at the end / when cancelled. */
export function nextStatus(s: OrderStatus): FlowStatus | null {
  if (s === "cancelled") return null;
  const i = ORDER_STATUSES.findIndex((x) => x.id === s);
  return i >= 0 && i < ORDER_STATUSES.length - 1 ? ORDER_STATUSES[i + 1].id : null;
}

/** "BD-10241", "bd 10241", "#10241" and "10241" all mean the same order. Returns null when there are too few digits. */
export function normalizeOrderNumber(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  return digits.length >= 4 ? formatOrderNumber(Number(digits)) : null;
}

/** A guest sees an order only when the email or the phone number they type is the one on it. */
export function orderMatchesContact(o: Pick<Order, "customer" | "shipping">, contact: string): boolean {
  const c = contact.trim().toLowerCase();
  if (!c) return false;
  if (c.includes("@")) return o.customer.email.trim().toLowerCase() === c;
  const phone = normalizePhone(c);
  return phone.length >= 10 && (normalizePhone(o.customer.phone) === phone || normalizePhone(o.shipping.phone) === phone);
}
