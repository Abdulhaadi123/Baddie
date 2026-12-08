"use client";

import { useActionState, useEffect, useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { makeDefaultAddressAction, removeAddressAction, saveAddressAction } from "@/app/(store)/account/actions";
import { AddressFields, EMPTY_ADDRESS, type AddressForm, type FormErrors } from "@/components/checkout/AddressFields";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Notice, SubmitButton, CheckField } from "@/components/ui/Form";
import { cn } from "@/lib/cn";
import type { SavedAddress } from "@/lib/commerce/orders";
import type { FormState } from "@/lib/form-state";
import { useUIStore } from "@/store/useUIStore";

const LABELS = ["Home", "Work", "Family"];

function AddressCard({ a, onEdit }: { a: SavedAddress; onEdit: () => void }) {
  const [removed, remove, removing] = useActionState(removeAddressAction, {} as FormState);
  const [, makeDefault, making] = useActionState(makeDefaultAddressAction, {} as FormState);
  const [asking, setAsking] = useState(false);
  return (
    <li className={cn("card flex flex-col p-5 sm:p-6", a.isDefault && "ring-2 !ring-fg")}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-[1.05rem] font-bold">
          <MapPin className="h-4 w-4" aria-hidden="true" /> {a.label}
        </p>
        {a.isDefault && <span className="rounded-full bg-fg px-3 py-1 font-display text-[0.7rem] font-extrabold text-bg">Default</span>}
      </div>
      <address className="mt-4 flex-1 text-[0.93rem] not-italic leading-relaxed">
        {a.fullName}
        <br />
        {a.line1}
        {a.line2 ? <>, {a.line2}</> : null}
        <br />
        {a.city}, {a.province}
        {a.postalCode ? ` ${a.postalCode}` : ""}
        <br />
        <span className="tnum text-muted">{a.phone}</span>
      </address>
      {removed.error && (
        <p role="alert" className="field-error mt-3">
          {removed.error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        {asking ? (
          <>
            <form action={remove}>
              <input type="hidden" name="id" value={a.id} />
              <button type="submit" className="btn btn-flag btn-sm" disabled={removing}>
                Yes, delete
              </button>
            </form>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
            </button>
            {!a.isDefault && (
              <form action={makeDefault}>
                <input type="hidden" name="id" value={a.id} />
                <button type="submit" className="btn btn-ghost btn-sm" disabled={making}>
                  <Star className="h-3.5 w-3.5" aria-hidden="true" /> Make default
                </button>
              </form>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(true)} aria-label={`Delete ${a.label} address`}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function AddressEditor({ customer, addresses, editing, onDone }: { customer: { name: string; phone: string }; addresses: SavedAddress[]; editing: SavedAddress | null; onDone: () => void }) {
  const pushToast = useUIStore((s) => s.pushToast);
  const [state, action, pending] = useActionState(saveAddressAction, {} as FormState);
  const [label, setLabel] = useState(editing?.label ?? (addresses.length === 0 ? "Home" : ""));
  const [form, setForm] = useState<AddressForm>(
    editing
      ? { fullName: editing.fullName, phone: editing.phone, line1: editing.line1, line2: editing.line2 ?? "", city: editing.city, province: editing.province, postalCode: editing.postalCode ?? "" }
      : { ...EMPTY_ADDRESS, fullName: customer.name, phone: customer.phone }
  );
  const [isDefault, setDefault] = useState(editing ? editing.isDefault : addresses.length === 0);

  // the server saved it: close the editor
  useEffect(() => {
    if (state.ok && state.data?.saved) {
      pushToast(state.message ?? "Address saved");
      onDone();
    }
  }, [state, pushToast, onDone]);

  const errors: FormErrors = Object.fromEntries(Object.entries(state.fieldErrors ?? {}).map(([k, v]) => [`addr.${k}`, v]));

  return (
    <form action={action} noValidate className="card p-5 sm:p-8" aria-label={editing ? "Edit address" : "Add an address"}>
      <h3 className="font-display text-[1.2rem] font-bold">{editing ? "Edit address" : "Add an address"}</h3>
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <div className="mt-6 grid gap-5">
        {state.error && !state.fieldErrors && <Notice tone="error">{state.error}</Notice>}
        <div>
          <Field label="Label" name="label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} placeholder="Home, Work…" list="address-labels" />
          <datalist id="address-labels">
            {LABELS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </div>
        <AddressFields value={form} onChange={setForm} errors={errors} prefix="addr" autoPrefix="shipping" nameLabel="Recipient name" named />
        <CheckField name="isDefault" checked={isDefault || !!editing?.isDefault} disabled={editing?.isDefault} onChange={(e) => setDefault(e.target.checked)} label="Use as my default address" hint={editing?.isDefault ? "Make another address the default to change this." : undefined} />
        {editing?.isDefault && <input type="hidden" name="isDefault" value="on" />}
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <SubmitButton busy={pending}>{editing ? "Save changes" : "Save address"}</SubmitButton>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddressesTab({ customer, addresses }: { customer: { name: string; phone: string }; addresses: SavedAddress[] }) {
  // "new", an address id, or null when the editor is closed
  const [editing, setEditing] = useState<string | null>(null);
  const current = editing && editing !== "new" ? addresses.find((a) => a.id === editing) ?? null : null;
  const close = () => setEditing(null);

  if (editing) return <AddressEditor key={editing} customer={customer} addresses={addresses} editing={current} onDone={close} />;

  if (addresses.length === 0) {
    return (
      <EmptyState icon={<MapPin strokeWidth={1.4} />} title="No saved addresses" text="Save where you want your fragrances delivered and checkout fills it in for you.">
        <button type="button" className="btn btn-solid btn-lg" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add an address
        </button>
      </EmptyState>
    );
  }

  return (
    <div>
      <ul className="grid gap-4 sm:grid-cols-2" aria-label="Saved addresses">
        {addresses.map((a) => (
          <AddressCard key={a.id} a={a} onEdit={() => setEditing(a.id)} />
        ))}
      </ul>
      <button type="button" className="btn btn-ghost mt-6" onClick={() => setEditing("new")}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Add another address
      </button>
    </div>
  );
}
