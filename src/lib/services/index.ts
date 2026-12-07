/**
 * SERVICE LAYER (frontend demo implementation).
 *
 * Every write the storefront makes goes through one of these functions. Today they act on Zustand stores that are saved
 * in this browser, and they pretend to be slow so the loading states can be seen. To connect a real backend (Supabase,
 * MongoDB behind route handlers, anything), keep these signatures and replace the bodies with fetch() calls. Nothing
 * else in the UI needs to change.
 */
import { PRODUCT_BY_ID } from "@/data/catalog";
import { DELIVERY_OPTIONS, type DeliveryId, type PaymentMethodId } from "@/data/store";
import { isCancellable, type Address, type Order } from "@/lib/commerce/orders";
import { computeTotals, priceLine } from "@/lib/commerce/pricing";
import { useAccountStore } from "@/store/useAccountStore";
import { useCartStore } from "@/store/useCartStore";
import { useInventoryStore } from "@/store/useInventoryStore";
import { useNewsletterStore } from "@/store/useShopperStore";
import { useOrdersStore } from "@/store/useOrdersStore";

const wait = (ms = 700) => new Promise<void>((r) => window.setTimeout(r, ms));

export interface PlaceOrderInput {
  customer: { name: string; email: string; phone: string };
  shipping: Address;
  billing: Address;
  billingSameAsShipping: boolean;
  paymentMethod: PaymentMethodId;
  delivery: DeliveryId;
  notes?: string;
}

export const orderService = {
  /** Creates an order from the current bag, takes the units out of stock and empties the bag. No payment is taken. */
  async place(input: PlaceOrderInput): Promise<Order> {
    await wait(1100);
    const cart = useCartStore.getState();
    const inventory = useInventoryStore.getState();
    const lines = cart.lines.flatMap((l) => {
      const product = PRODUCT_BY_ID[l.productId];
      return product ? [priceLine(product, l.variantId, l.quantity, inventory.sold)] : [];
    });
    if (!lines.length) throw new Error("Your bag is empty.");
    const short = lines.find((l) => l.quantity > l.available);
    if (short) throw new Error(`${short.product.name} only has ${short.available} left. Please update your bag.`);

    const totals = computeTotals(lines, { couponCode: cart.couponCode, delivery: input.delivery, city: input.shipping.city });
    const option = DELIVERY_OPTIONS.find((d) => d.id === (totals.expressAvailable ? input.delivery : "standard")) ?? DELIVERY_OPTIONS[0];
    const order = useOrdersStore.getState().place({
      paymentMethod: input.paymentMethod,
      customer: input.customer,
      accountKey: useAccountStore.getState().sessionEmail ?? undefined,
      shipping: input.shipping,
      billing: input.billingSameAsShipping ? input.shipping : input.billing,
      billingSameAsShipping: input.billingSameAsShipping,
      items: lines.map((l) => ({
        productId: l.product.id,
        name: l.product.name,
        variantLabel: l.variantLabel,
        unitPrice: l.unit,
        quantity: l.quantity,
      })),
      subtotal: totals.subtotal,
      discount: totals.couponDiscount,
      couponCode: totals.coupon?.code,
      shippingFee: totals.shipping,
      total: totals.total,
      delivery: { id: option.id, label: option.label, eta: option.eta },
      giftWrap: cart.giftWrap || undefined,
      giftNote: cart.giftNote || undefined,
      notes: input.notes || undefined,
    });
    for (const l of lines) inventory.adjust(l.product.id, l.quantity);
    cart.clear();
    return order;
  },

  /** Customers can cancel until the order is boxed. */
  async cancel(id: string, reason = "Cancelled at the customer's request"): Promise<Order> {
    await wait(600);
    const orders = useOrdersStore.getState();
    const order = orders.orders.find((o) => o.id === id);
    if (!order) throw new Error("We could not find that order.");
    if (!isCancellable(order)) throw new Error("This order has already been boxed, so it can no longer be cancelled online.");
    orders.setStatus(id, "cancelled", reason);
    for (const item of order.items) useInventoryStore.getState().adjust(item.productId, -item.quantity);
    return useOrdersStore.getState().orders.find((o) => o.id === id)!;
  },

  /** Order tracking by number plus the phone or email used at checkout. */
  async track(number: string, contact: string): Promise<Order | null> {
    await wait(700);
    const n = number.trim().toUpperCase().replace(/^#/, "");
    const c = contact.trim().toLowerCase();
    const digits = c.replace(/\D/g, "");
    return (
      useOrdersStore.getState().orders.find((o) => {
        if (o.number.toUpperCase() !== n && o.number.toUpperCase() !== `BD-${n}`) return false;
        if (o.customer.email.toLowerCase() === c) return true;
        const phone = o.customer.phone.replace(/\D/g, "");
        return digits.length >= 7 && (phone.endsWith(digits.slice(-9)) || digits.endsWith(phone.slice(-9)));
      }) ?? null
    );
  },
};

export const newsletterService = {
  /** Sign-ups are stored in this browser only; no email is sent anywhere. */
  async subscribe(email: string): Promise<void> {
    await wait(600);
    useNewsletterStore.getState().subscribe(email.trim().toLowerCase());
  },
};

export interface ContactInput {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export const contactService = {
  /** Posts to /api/contact, which validates the message. Nothing is emailed until a mail provider is connected there. */
  async send(input: ContactInput): Promise<void> {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "We could not send your message. Please try again.");
    }
  },
};
