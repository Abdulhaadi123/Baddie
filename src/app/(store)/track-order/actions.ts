"use server";

import { normalizeOrderNumber } from "@/lib/commerce/orders";
import type { CancelState, TrackState } from "@/lib/commerce/track";
import { authorizeCustomer, getCustomerSession } from "@/server/auth/customer-dal";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { cancelOrderForShopper, getCustomerOrder, toPublicOrder, trackOrder } from "@/server/services/orders";
import { orderViewToken } from "@/server/auth/tokens";

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim().slice(0, 254) : "");

/** Finds an order from its number plus the email or phone used at checkout. Signed-in shoppers can leave the contact empty for their own orders. */
export async function trackOrderAction(_previous: TrackState, formData: FormData): Promise<TrackState> {
  const number = text(formData.get("number"));
  const contact = text(formData.get("contact"));
  const values = { number, contact };
  const normalized = normalizeOrderNumber(number);
  if (!normalized) return { error: "That does not look like an order number. It looks like BD-10241.", fieldErrors: { number: "Enter your order number, like BD-10241." }, values };

  const session = await getCustomerSession();
  if (!contact && !session) return { error: "Enter the email or phone number you used at checkout.", fieldErrors: { contact: "Enter the email or phone number you used at checkout." }, values };

  const ctx = await getContext();
  if (!contact && session) {
    const own = await getCustomerOrder(ctx.db, normalized, { id: session.customer.id, email: session.customer.email, emailVerified: session.customer.emailVerified });
    if (own) return { order: toPublicOrder(own), token: orderViewToken(own.id), values };
    return { error: "We could not find that order in your account. If you placed it as a guest, enter the email or phone you used at checkout.", values };
  }
  const info = await clientInfo();
  const result = await trackOrder(ctx, { number: normalized, contact, ip: info.ip });
  if (!result.ok) return { error: result.error, values };
  return { order: result.order, token: result.token, values };
}

/**
 * Cancels an order. The proof is either the signed link token (confirmation page, tracking result) or, with no token,
 * the signed-in session. The server never takes the shopper's word for who they are.
 */
export async function cancelOrderAction(number: string, token: string | null): Promise<CancelState> {
  const ctx = await getContext();
  const info = await clientInfo();
  if (token) return cancelOrderForShopper(ctx, { number: String(number), proof: { token: String(token) }, ip: info.ip });
  const auth = await authorizeCustomer();
  if (!auth.ok) return { ok: false, error: auth.error };
  return cancelOrderForShopper(ctx, {
    number: String(number),
    proof: { customer: { id: auth.customer.id, email: auth.customer.email, emailVerified: auth.customer.emailVerified } },
    ip: info.ip,
  });
}
