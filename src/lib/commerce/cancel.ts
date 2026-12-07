"use client";

import { useInventoryStore } from "@/store/useInventoryStore";
import { useOrdersStore } from "@/store/useOrdersStore";
import { isCancellable, type Order } from "./orders";

/** Cancels an order that has not been boxed yet and puts its units back on the shelf. Returns false if it is too late. */
export function cancelOrder(order: Pick<Order, "id">): boolean {
  const current = useOrdersStore.getState().orders.find((o) => o.id === order.id);
  if (!current || !isCancellable(current)) return false;
  useOrdersStore.getState().setStatus(current.id, "cancelled", "Cancelled by the customer");
  for (const it of current.items) useInventoryStore.getState().adjust(it.productId, -it.quantity);
  return true;
}
