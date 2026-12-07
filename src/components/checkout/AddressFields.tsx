"use client";

import { useId } from "react";
import { Field, SelectField } from "@/components/ui/Form";
import { CITY_PROVINCE, CITY_SUGGESTIONS, PROVINCES } from "@/data/geo";
import { isPhone } from "@/lib/validation";

export interface AddressForm {
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  province: string;
  postalCode: string;
}

export const EMPTY_ADDRESS: AddressForm = { fullName: "", phone: "", line1: "", line2: "", city: "", province: "", postalCode: "" };
export type FormErrors = Partial<Record<string, string>>;

/** Required fields and shape checks for one address. Errors are keyed `${prefix}.${field}`. */
export function validateAddress(a: AddressForm, prefix: string): FormErrors {
  const e: FormErrors = {};
  if (a.fullName.trim().length < 2) e[`${prefix}.fullName`] = "Enter the recipient's full name.";
  if (!isPhone(a.phone)) e[`${prefix}.phone`] = "Enter a phone number, like 0300 1234567.";
  if (a.line1.trim().length < 5) e[`${prefix}.line1`] = "Enter the house or flat number and the street.";
  if (a.city.trim().length < 2) e[`${prefix}.city`] = "Enter the city.";
  if (!a.province) e[`${prefix}.province`] = "Choose the province.";
  if (a.postalCode && !/^\d{4,6}$/.test(a.postalCode.trim())) e[`${prefix}.postalCode`] = "Use the 5-digit postal code, or leave it empty.";
  return e;
}

/** One address as a set of labelled fields. `prefix` namespaces the ids and error keys; `autoPrefix` is the autocomplete section. */
export function AddressFields({
  value, onChange, errors, prefix, autoPrefix = "shipping", nameLabel = "Full name",
}: { value: AddressForm; onChange: (v: AddressForm) => void; errors: FormErrors; prefix: string; autoPrefix?: string; nameLabel?: string }) {
  const set = (patch: Partial<AddressForm>) => onChange({ ...value, ...patch });
  const dl = `cities-${useId()}`;
  const err = (k: keyof AddressForm) => errors[`${prefix}.${k}`];
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={`${prefix}-name`} label={nameLabel} autoComplete={`${autoPrefix} name`} value={value.fullName} onChange={(e) => set({ fullName: e.target.value })} error={err("fullName")} />
      <Field id={`${prefix}-phone`} label="Phone" type="tel" inputMode="tel" autoComplete={`${autoPrefix} tel`} placeholder="0300 1234567" value={value.phone} onChange={(e) => set({ phone: e.target.value })} error={err("phone")} hint="The courier calls this number before delivery." />
      <Field id={`${prefix}-line1`} className="sm:col-span-2" label="Address" autoComplete={`${autoPrefix} address-line1`} placeholder="House / flat number, street, area" value={value.line1} onChange={(e) => set({ line1: e.target.value })} error={err("line1")} />
      <Field id={`${prefix}-line2`} className="sm:col-span-2" label="Landmark or apartment" optional autoComplete={`${autoPrefix} address-line2`} value={value.line2} onChange={(e) => set({ line2: e.target.value })} />
      <Field
        id={`${prefix}-city`}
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
      <SelectField id={`${prefix}-province`} label="Province" autoComplete={`${autoPrefix} address-level1`} placeholder="Choose…" options={PROVINCES} value={value.province} onChange={(e) => set({ province: e.target.value })} error={err("province")} />
      <Field id={`${prefix}-postal`} label="Postal code" optional inputMode="numeric" autoComplete={`${autoPrefix} postal-code`} value={value.postalCode} onChange={(e) => set({ postalCode: e.target.value })} error={err("postalCode")} />
    </div>
  );
}
