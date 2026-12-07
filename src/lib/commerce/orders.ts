import type { DeliveryId, PaymentMethodId } from "@/data/store";
import { STORE } from "@/data/store";
import { normalizePhone } from "@/lib/validation";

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

export const PAYMENT_STATUSES = [
  { id: "unpaid", label: "Pay on delivery" },
  { id: "awaiting-transfer", label: "Awaiting transfer" },
  { id: "paid", label: "Paid" },
  { id: "refunded", label: "Refunded" },
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]["id"];

export const statusLabel = (s: OrderStatus) => (s === "cancelled" ? "Cancelled" : ORDER_STATUSES.find((x) => x.id === s)?.label ?? s);
export const paymentLabel = (s: PaymentStatus) => PAYMENT_STATUSES.find((x) => x.id === s)?.label ?? s;
export const paymentMethodLabel = (m: PaymentMethodId) => (m === "cod" ? "Cash on delivery" : "Bank transfer");

export interface Address {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postalCode?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  variantLabel?: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderEvent {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface Order {
  id: string;
  number: string;
  createdAt: string;
  status: OrderStatus;
  paymentMethod: PaymentMethodId;
  paymentStatus: PaymentStatus;
  customer: { name: string; email: string; phone: string };
  /** lower-case email of the signed-in account that placed it, if any */
  accountKey?: string;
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
  timeline: OrderEvent[];
}

export type OrderDraft = Omit<Order, "id" | "number" | "createdAt" | "status" | "paymentStatus" | "timeline">;

/** Customers can cancel until the order is boxed. */
export const isCancellable = (o: Pick<Order, "status">) => o.status === "pending" || o.status === "confirmed";

export const formatOrderNumber = (n: number) => `BD-${n}`;

export function initialPaymentStatus(method: PaymentMethodId): PaymentStatus {
  return method === "cod" ? "unpaid" : "awaiting-transfer";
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
export function orderMatchesContact(o: Order, contact: string): boolean {
  const c = contact.trim().toLowerCase();
  if (!c) return false;
  if (c.includes("@")) return o.customer.email.trim().toLowerCase() === c;
  const phone = normalizePhone(c);
  return phone.length >= 10 && (normalizePhone(o.customer.phone) === phone || normalizePhone(o.shipping.phone) === phone);
}

/** Orders that belong to an account: placed while signed in, or placed as a guest with the same email. */
export function ordersForAccount(orders: Order[], email: string): Order[] {
  const k = email.trim().toLowerCase();
  return orders.filter((o) => o.accountKey === k || o.customer.email.trim().toLowerCase() === k);
}

export const FIRST_ORDER_NUMBER = 10240;
export const SHIPPING_FREE_OVER = STORE.freeShippingThreshold;
