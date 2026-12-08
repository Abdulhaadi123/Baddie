"use client";

import { useId } from "react";
import { Field, SelectField } from "@/components/ui/Form";
import { CITY_PROVINCE, CITY_SUGGESTIONS, PROVINCES } from "@/data/geo";

import { EMPTY_ADDRESS, validateAddress, type AddressForm, type FormErrors } from "@/lib/commerce/checkout";

export { EMPTY_ADDRESS, validateAddress };
export type { AddressForm, FormErrors };

/** One address as a set of labelled fields. `prefix` namespaces the ids and error keys; `autoPrefix` is the autocomplete section. */
export function AddressFields({
  value, onChange, errors, prefix, autoPrefix = "shipping", nameLabel = "Full name", named = false,
}: { value: AddressForm; onChange: (v: AddressForm) => void; errors: FormErrors; prefix: string; autoPrefix?: string; nameLabel?: string; /** give the inputs `name`s (fullName, phone, line1…) so the fields are sent when a form is submitted */ named?: boolean }) {
  const set = (patch: Partial<AddressForm>) => onChange({ ...value, ...patch });
  const dl = `cities-${useId()}`;
  const err = (k: keyof AddressForm) => errors[`${prefix}.${k}`];
  const nm = (k: keyof AddressForm) => (named ? k : undefined);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={`${prefix}-name`} name={nm("fullName")} label={nameLabel} autoComplete={`${autoPrefix} name`} value={value.fullName} onChange={(e) => set({ fullName: e.target.value })} error={err("fullName")} />
      <Field id={`${prefix}-phone`} name={nm("phone")} label="Phone" type="tel" inputMode="tel" autoComplete={`${autoPrefix} tel`} placeholder="0300 1234567" value={value.phone} onChange={(e) => set({ phone: e.target.value })} error={err("phone")} hint="The courier calls this number before delivery." />
      <Field id={`${prefix}-line1`} name={nm("line1")} className="sm:col-span-2" label="Address" autoComplete={`${autoPrefix} address-line1`} placeholder="House / flat number, street, area" value={value.line1} onChange={(e) => set({ line1: e.target.value })} error={err("line1")} />
      <Field id={`${prefix}-line2`} name={nm("line2")} className="sm:col-span-2" label="Landmark or apartment" optional autoComplete={`${autoPrefix} address-line2`} value={value.line2} onChange={(e) => set({ line2: e.target.value })} />
      <Field
        id={`${prefix}-city`}
        name={nm("city")}
        label="City"
        autoComplete={`${autoPrefix} address-level2`}
        list={dl}
        value={value.city}
        onChange={(e) => {
          const city = e.target.value;
          const known = CITY_PROVINCE[city.trim()];
          set(known && !value.province ? { city, province: known } : { city });
        }}
        error={err("city")}
      />
      <datalist id={dl}>
        {CITY_SUGGESTIONS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <SelectField id={`${prefix}-province`} name={nm("province")} label="Province" autoComplete={`${autoPrefix} address-level1`} placeholder="Choose…" options={PROVINCES} value={value.province} onChange={(e) => set({ province: e.target.value })} error={err("province")} />
      <Field id={`${prefix}-postal`} name={nm("postalCode")} label="Postal code" optional inputMode="numeric" autoComplete={`${autoPrefix} postal-code`} value={value.postalCode} onChange={(e) => set({ postalCode: e.target.value })} error={err("postalCode")} />
    </div>
  );
}
