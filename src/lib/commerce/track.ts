import type { Order } from "./orders";

/** What the "track an order" form gets back from the server. */
export interface TrackState {
  error?: string;
  /** set when the order was found; `token` is the signed link proof that lets this browser cancel it */
  order?: Order;
  token?: string;
  fieldErrors?: { number?: string; contact?: string };
  values?: { number: string; contact: string };
}

export type CancelState = { ok: true; order: Order } | { ok: false; error: string };
