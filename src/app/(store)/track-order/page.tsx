import type { Metadata } from "next";
import { TrackOrderPage, type TrackedOrder } from "@/components/orders/TrackOrderPage";
import { first, type SearchParams } from "@/lib/search-params";
import { getCustomerSession } from "@/server/auth/customer-dal";
import { getContext } from "@/server/context";
import { getCustomerOrder, getOrderByToken, listCustomerOrders, toPublicOrder } from "@/server/services/orders";

export const metadata: Metadata = {
  title: "Track an order",
  description: "Follow your BADDIE order from the box to your door with your order number.",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function TrackOrderRoute({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const number = first(params.order);
  const token = first(params.t);
  const [session, ctx] = [await getCustomerSession(), await getContext()];

  // two ways in without typing a contact detail: the signed link from the confirmation, or being signed in as the owner
  let initial: TrackedOrder | null = null;
  if (number && token) {
    const record = await getOrderByToken(ctx, number, token);
    if (record) initial = { order: toPublicOrder(record), token };
  } else if (number && session) {
    const record = await getCustomerOrder(ctx.db, number, session.customer);
    if (record) initial = { order: toPublicOrder(record), token: null };
  }

  const recent = session ? (await listCustomerOrders(ctx.db, session.customer)).slice(0, 4).map((o) => ({ id: o.id, number: o.number, status: o.status })) : [];
  return <TrackOrderPage initial={initial} signedIn={!!session} recent={recent} notFound={!!number && !initial && !!(token || session)} prefill={number.slice(0, 20)} />;
}
