"use client";

import { useState } from "react";
import { AdminForm, CheckField, Input, Select, Submit, Textarea } from "@/components/admin/forms";
import { ORDER_STATUSES, nextStatus, type OrderStatus, type OrderTracking } from "@/lib/commerce/orders";
import { cancelAction, noteAction, statusAction, trackingAction } from "../actions";

/** The little forms on an order's screen. Each runs its own Server Action and the page refreshes with the result. */

export function StatusForm({ orderId, current }: { orderId: string; current: OrderStatus }) {
  const next = nextStatus(current);
  return (
    <AdminForm action={statusAction}>
      <input type="hidden" name="id" value={orderId} />
      <Select
        label="New status"
        name="status"
        defaultValue={next ?? current}
        options={ORDER_STATUSES.map((s) => ({ value: s.id, label: s.id === current ? `${s.label} (now)` : s.label }))}
      />
      <Input label="Note for the history" name="note" optional maxLength={300} hint="Shown to the customer on their tracking page." />
      <CheckField name="notify" defaultChecked label="Tell the customer by email" hint="Sent for confirmed, shipped, out for delivery and delivered." />
      <Submit>Update status</Submit>
    </AdminForm>
  );
}

export function TrackingForm({ orderId, tracking }: { orderId: string; tracking?: OrderTracking }) {
  return (
    <AdminForm action={trackingAction}>
      <input type="hidden" name="id" value={orderId} />
      <Input label="Courier" name="courier" defaultValue={tracking?.courier ?? ""} maxLength={60} placeholder="TCS, Leopards, M&P…" />
      <Input label="Tracking number" name="number" defaultValue={tracking?.number ?? ""} maxLength={80} />
      <Input label="Tracking link" name="url" type="url" optional defaultValue={tracking?.url ?? ""} maxLength={300} placeholder="https://" />
      <Submit>Save tracking</Submit>
    </AdminForm>
  );
}

export function NoteForm({ orderId }: { orderId: string }) {
  return (
    <AdminForm action={noteAction} className="" >
      <input type="hidden" name="id" value={orderId} />
      <Textarea label="Add a note" name="note" rows={3} maxLength={1000} required />
      <Submit variant="default">Add note</Submit>
    </AdminForm>
  );
}

/** Cancelling is hard to undo, so the form only appears after a deliberate first click. */
export function CancelOrderForm({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="adm-btn" data-variant="danger" onClick={() => setOpen(true)}>
        Cancel this order…
      </button>
    );
  }
  return (
    <AdminForm action={cancelAction}>
      <input type="hidden" name="id" value={orderId} />
      <Input label="Reason" name="reason" optional maxLength={300} hint="Included in the email to the customer." />
      <CheckField name="notify" defaultChecked label="Tell the customer by email" />
      <div className="row">
        <Submit variant="danger">Yes, cancel the order</Submit>
        <button type="button" className="adm-btn" data-variant="ghost" onClick={() => setOpen(false)}>
          Keep it
        </button>
      </div>
    </AdminForm>
  );
}
