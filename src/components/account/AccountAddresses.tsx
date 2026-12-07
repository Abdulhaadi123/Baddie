"use client";

import { useState, type FormEvent } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { AddressFields, EMPTY_ADDRESS, validateAddress, type AddressForm, type FormErrors } from "@/components/checkout/AddressFields";
import { CheckField, Field } from "@/components/ui/Form";
import { EmptyState } from "@/components/ui/EmptyState";
import { normalizePhone } from "@/lib/validation";
import { cn } from "@/lib/cn";
import { useAccountStore, type Profile, type SavedAddress } from "@/store/useAccountStore";
import { useUIStore } from "@/store/useUIStore";

const LABELS = ["Home", "Work", "Family"];

function AddressCard({ a, onEdit }: { a: SavedAddress; onEdit: () => void }) {
  const remove = useAccountStore((s) => s.removeAddress);
  const makeDefault = useAccountStore((s) => s.setDefaultAddress);
  const pushToast = useUIStore((s) => s.pushToast);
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
      <div className="mt-5 flex flex-wrap gap-2">
        {asking ? (
          <>
            <button
              type="button"
              className="btn btn-flag btn-sm"
              onClick={() => {
                remove(a.id);
                pushToast("Address removed", { tone: "info" });
              }}
            >
              Yes, delete
            </button>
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => makeDefault(a.id)}>
                <Star className="h-3.5 w-3.5" aria-hidden="true" /> Make default
              </button>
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

function AddressEditor({ profile, editing, onDone }: { profile: Profile; editing: SavedAddress | null; onDone: () => void }) {
  const save = useAccountStore((s) => s.saveAddress);
  const pushToast = useUIStore((s) => s.pushToast);
  const [label, setLabel] = useState(editing?.label ?? (profile.addresses.length === 0 ? "Home" : ""));
  const [form, setForm] = useState<AddressForm>(
    editing
      ? { fullName: editing.fullName, phone: editing.phone, line1: editing.line1, line2: editing.line2 ?? "", city: editing.city, province: editing.province, postalCode: editing.postalCode ?? "" }
      : { ...EMPTY_ADDRESS, fullName: profile.name, phone: profile.phone }
  );
  const [isDefault, setDefault] = useState(editing ? editing.isDefault : profile.addresses.length === 0);
  const [errors, setErrors] = useState<FormErrors>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err = validateAddress(form, "addr");
    setErrors(err);
    if (Object.keys(err).length) {
      pushToast("Please check the highlighted fields.", { tone: "error" });
      return;
    }
    save({
      id: editing?.id,
      label: label.trim() || "Address",
      fullName: form.fullName.trim(),
      phone: normalizePhone(form.phone),
      line1: form.line1.trim(),
      line2: form.line2.trim() || undefined,
      city: form.city.trim(),
      province: form.province,
      postalCode: form.postalCode.trim() || undefined,
      isDefault: isDefault || editing?.isDefault,
    });
    pushToast(editing ? "Address updated" : "Address saved");
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="card p-5 sm:p-8" aria-label={editing ? "Edit address" : "Add an address"}>
      <h3 className="font-display text-[1.2rem] font-bold">{editing ? "Edit address" : "Add an address"}</h3>
      <div className="mt-6 grid gap-5">
        <div>
          <Field label="Label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} placeholder="Home, Work…" list="address-labels" />
          <datalist id="address-labels">
            {LABELS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </div>
        <AddressFields value={form} onChange={setForm} errors={errors} prefix="addr" autoPrefix="shipping" nameLabel="Recipient name" />
        <CheckField checked={isDefault} disabled={editing?.isDefault} onChange={(e) => setDefault(e.target.checked)} label="Use as my default address" hint={editing?.isDefault ? "Make another address the default to change this." : undefined} />
      </div>
      <div className="mt-7 flex flex-wrap gap-3">
        <button type="submit" className="btn btn-solid">
          {editing ? "Save changes" : "Save address"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddressesTab({ profile }: { profile: Profile }) {
  // "new", an address id, or null when the editor is closed
  const [editing, setEditing] = useState<string | null>(null);
  const current = editing && editing !== "new" ? profile.addresses.find((a) => a.id === editing) ?? null : null;

  if (editing) return <AddressEditor key={editing} profile={profile} editing={current} onDone={() => setEditing(null)} />;

  if (profile.addresses.length === 0) {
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
        {profile.addresses.map((a) => (
          <AddressCard key={a.id} a={a} onEdit={() => setEditing(a.id)} />
        ))}
      </ul>
      <button type="button" className="btn btn-ghost mt-6" onClick={() => setEditing("new")}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Add another address
      </button>
    </div>
  );
}
