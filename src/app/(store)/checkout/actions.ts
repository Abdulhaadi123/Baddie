"use server";

import type { CheckoutPayload, PlaceOutcome } from "@/lib/commerce/checkout";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { placeOrder } from "@/server/services/orders";

/**
 * Places the order. The browser sends only what the shopper chose (which fragrances, how many, where to, how to pay);
 * every price, the stock, the coupon and the delivery fee are worked out again here from what is stored.
 */
export async function placeOrderAction(payload: CheckoutPayload & { expectedTotal?: number }): Promise<PlaceOutcome> {
  const [ctx, info, session] = [await getContext(), await clientInfo(), await getCustomerSession()];
  const result = await placeOrder(ctx, payload ?? ({} as CheckoutPayload), { customerId: session?.customer.id ?? null, ip: info.ip });
  if (!result.ok) {
    const { ok: _ok, ...rest } = result;
    void _ok;
    return { ok: false, ...rest };
  }
  return { ok: true, redirectTo: `/order-confirmation?order=${encodeURIComponent(result.order.number)}&t=${encodeURIComponent(result.token)}` };
}
